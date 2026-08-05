const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 8080;

// ---------- CORS ----------
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, x-platform-token');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json());

// ---------- Auth ----------
const EXPECTED_TOKEN = process.env.PLATFORM_TOKEN || 'FintechSandboxSecureToken2026';

const securityAuthenticator = (req, res, next) => {
  const platformToken = req.headers['x-platform-token'];
  if (!platformToken || platformToken !== EXPECTED_TOKEN) {
    return res.status(401).json({
      success: false,
      error: 'Access Denied: Request lacks valid authentication credentials.',
    });
  }
  next();
};

// ---------- Database (with SSL for RDS) ----------
const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  port: 5432,
  connectionTimeoutMillis: 5000,
  ssl: {
    rejectUnauthorized: false
  }
});

// ---------- Schema bootstrap (idempotent) ----------
async function ensureSchema() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id            SERIAL PRIMARY KEY,
        amount        NUMERIC(12, 2) NOT NULL,
        currency      VARCHAR(3) DEFAULT 'GBP',
        status        VARCHAR(32) DEFAULT 'completed',
        description   TEXT,
        created_at    TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    const { rows } = await pool.query('SELECT COUNT(*) FROM transactions');
    if (parseInt(rows[0].count, 10) === 0) {
      await pool.query(`
        INSERT INTO transactions (amount, currency, status, description) VALUES
          (150.00, 'GBP', 'completed', 'Initial seed transfer'),
          (42.50,  'GBP', 'completed', 'Coffee payment'),
          (999.99, 'GBP', 'pending',   'Large transfer');
      `);
      console.log('Seeded sample transactions');
    }

    console.log('Schema check complete – transactions table ready');
  } catch (err) {
    console.error('Schema init failed:', err.message);
  }
}

ensureSchema();

// ---------- Health ----------
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'healthy',
      service: 'transaction-service',
      database: 'connected',
    });
  } catch (err) {
    res.status(500).json({
      status: 'unhealthy',
      service: 'transaction-service',
      error: err.message,
    });
  }
});

// ---------- Protected routes ----------
app.get('/api/transactions', securityAuthenticator, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM transactions ORDER BY created_at DESC LIMIT 10'
    );
    res.json({ success: true, service: 'transaction', data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Transaction engine listening safely on port ${PORT}`);
});