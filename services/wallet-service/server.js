const express = require('express');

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

// ---------- Health (keep original path) ----------
app.get('/wallet/health', (req, res) => {
  res.status(200).json({ status: 'healthy', service: 'wallet-service' });
});

// ---------- Protected routes ----------
app.get('/api/wallet', securityAuthenticator, async (req, res) => {
  try {
    res.json({
      success: true,
      service: 'wallet-ledger',
      balance: 5000.0,
      currency: 'GBP',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Wallet microservice live on port ${PORT}`));