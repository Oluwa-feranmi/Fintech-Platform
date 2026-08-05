import React, { useState, useEffect } from 'react';

function App() {
  const [systemStatus, setSystemStatus] = useState('Connecting to API Gateway...');
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  // Vite exposes only variables prefixed with VITE_
  // In GitHub Actions set: VITE_API_URL=${{ steps.tf_outputs.outputs.ALB_URL }}
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

  // Optional: same token the microservices expect (move to env later for production)
  const PLATFORM_TOKEN = import.meta.env.VITE_PLATFORM_TOKEN || 'FintechSandboxSecureToken2026';

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setError(null);

      try {
        // 1. Health check (open endpoint)
        const healthRes = await fetch(`${API_BASE_URL}/health`, {
          signal: controller.signal,
        });

        if (!healthRes.ok) {
          throw new Error(`Health check failed (${healthRes.status})`);
        }

        const healthData = await healthRes.json();
        setSystemStatus(
          `System Online · ${healthData.service || 'transaction-service'} · DB: ${
            healthData.database || healthData.status || 'ok'
          }`
        );

        // 2. Load recent transactions (protected)
        const txRes = await fetch(`${API_BASE_URL}/api/transactions`, {
          headers: {
            'x-platform-token': PLATFORM_TOKEN,
          },
          signal: controller.signal,
        });

        if (!txRes.ok) {
          const errBody = await txRes.json().catch(() => ({}));
          throw new Error(errBody.error || `Transactions request failed (${txRes.status})`);
        }

        const txData = await txRes.json();
        setTransactions(txData.data || []);
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error(err);
        setError(err.message);
        setSystemStatus('System Degradation Detected');
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
    return () => controller.abort();
  }, [API_BASE_URL, PLATFORM_TOKEN]);

  return (
    <div
      style={{
        padding: '40px',
        fontFamily: 'sans-serif',
        backgroundColor: '#f4f6f9',
        minHeight: '100vh',
      }}
    >
      <header style={{ borderBottom: '2px solid #eaeaea', paddingBottom: '20px' }}>
        <h1 style={{ color: '#1e293b', margin: 0 }}>Fintech Platform Control Console</h1>
        <p
          style={{
            display: 'inline-block',
            padding: '6px 12px',
            borderRadius: '4px',
            fontSize: '14px',
            fontWeight: 'bold',
            backgroundColor: error ? '#fee2e2' : '#dcfce7',
            color: error ? '#991b1b' : '#166534',
            marginTop: '10px',
          }}
        >
          Status: {systemStatus}
        </p>
      </header>

      <main style={{ marginTop: '30px' }}>
        <div
          style={{
            backgroundColor: '#ffffff',
            padding: '24px',
            borderRadius: '8px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          }}
        >
          <h2 style={{ color: '#334155', marginTop: 0 }}>Ledger Transactions</h2>

          {loading && <p style={{ color: '#64748b' }}>Loading ledger…</p>}

          {error && (
            <p style={{ color: '#dc2626' }}>
              Error syncing ledger: {error}
            </p>
          )}

          {!loading && !error && transactions.length === 0 && (
            <p style={{ color: '#64748b' }}>No recent transaction data inside ledger.</p>
          )}

          {!loading && transactions.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {transactions.map((tx, idx) => (
                <li
                  key={tx.id || idx}
                  style={{
                    padding: '10px 0',
                    borderBottom: '1px solid #f1f5f9',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '16px',
                  }}
                >
                  <span>
                    {tx.amount != null ? Number(tx.amount).toFixed(2) : '—'}{' '}
                    {tx.currency || ''}
                  </span>
                  <span style={{ color: '#64748b' }}>{tx.status || 'unknown'}</span>
                  {tx.created_at && (
                    <span style={{ color: '#94a3b8', fontSize: '13px' }}>
                      {new Date(tx.created_at).toLocaleString()}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;