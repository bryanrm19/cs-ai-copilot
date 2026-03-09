import React, { useState } from 'react';
import CustomerBrowser from '../CustomerBrowser/CustomerBrowser.jsx';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

const s = {
  container: { height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  header: {
    padding: '10px 14px', fontSize: 12, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: 1, color: '#64748b', borderBottom: '1px solid #1e293b',
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  },
  browseBtn: {
    fontSize: 11, fontWeight: 600, color: '#3b82f6', cursor: 'pointer',
    background: 'transparent', border: '1px solid #1d3a5f', borderRadius: 5,
    padding: '2px 8px', textTransform: 'none', letterSpacing: 0,
  },
  body: { flex: 1, overflowY: 'auto', padding: '12px 14px' },
  name: { fontSize: 16, fontWeight: 700, color: '#f1f5f9', marginBottom: 4 },
  meta: { fontSize: 12, color: '#94a3b8', marginBottom: 2 },
  badge: (status) => ({
    display: 'inline-block', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 99,
    background: status === 'active' ? '#14532d' : status === 'suspended' ? '#451a03' : '#1e293b',
    color: status === 'active' ? '#4ade80' : status === 'suspended' ? '#fb923c' : '#64748b',
    marginLeft: 6,
  }),
  section: { marginTop: 14 },
  sectionTitle: { fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: '#475569', marginBottom: 6 },
  txRow: { fontSize: 12, color: '#cbd5e1', padding: '4px 0', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between' },
  searchInput: { width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: 6, padding: '7px 10px', color: '#f1f5f9', fontSize: 13, marginBottom: 8, outline: 'none' },
  resultRow: { padding: '6px 8px', cursor: 'pointer', borderRadius: 6, fontSize: 13, color: '#cbd5e1' },
  empty: { color: '#475569', fontSize: 13, textAlign: 'center', marginTop: 30 },
  changeRow: { marginTop: 10, display: 'flex', gap: 12 },
  linkBtn: { fontSize: 11, color: '#475569', cursor: 'pointer', textDecoration: 'underline', background: 'none', border: 'none', padding: 0 },
};

function VerifBadge({ status }) {
  if (!status) return null;
  return (
    <span style={{ marginLeft: 5, fontSize: 11, fontWeight: 700, color: status === 'verified' ? '#4ade80' : '#f87171' }}>
      {status === 'verified' ? '✓' : '✗'}
    </span>
  );
}

export default function CustomerProfile({ customer, onCustomerChange, fieldVerifications = {} }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);

  async function handleSearch(e) {
    const q = e.target.value;
    setSearchQuery(q);
    if (q.length < 2) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/customers/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setSearchResults(data);
    } finally {
      setSearching(false);
    }
  }

  async function selectCustomer(c) {
    setSearchQuery('');
    setSearchResults([]);
    const res = await fetch(`${BACKEND_URL}/api/customers/${c.id}`);
    const full = await res.json();
    onCustomerChange(full);
  }

  return (
    <>
      <div style={s.container}>
        <div style={s.header}>
          <span>Customer Profile</span>
          <button style={s.browseBtn} onClick={() => setBrowserOpen(true)}>
            Browse All
          </button>
        </div>

        <div style={s.body}>
          {!customer && (
            <>
              <p style={s.empty}>No customer matched by phone.</p>
              <div style={{ marginTop: 12 }}>
                <input
                  style={s.searchInput}
                  placeholder="Search by name, email, or account #"
                  value={searchQuery}
                  onChange={handleSearch}
                />
                {searchResults.map((r) => (
                  <div key={r.id} style={s.resultRow} onClick={() => selectCustomer(r)}>
                    {r.full_name} — {r.email || r.account_number}
                  </div>
                ))}
              </div>
            </>
          )}

          {customer && (
            <>
              <div style={s.name}>
                {customer.full_name}
                <VerifBadge status={fieldVerifications.name} />
                <span style={s.badge(customer.status)}>{customer.status}</span>
              </div>
              <div style={s.meta}>{customer.email}<VerifBadge status={fieldVerifications.email} /></div>
              <div style={s.meta}>Acct: {customer.account_number || '—'}<VerifBadge status={fieldVerifications.account_number} /></div>
              <div style={s.meta}>Phone: {customer.phone}<VerifBadge status={fieldVerifications.phone} /></div>
              <div style={s.meta}>Member since {customer.created_at?.slice(0, 10)}</div>

              {customer.products?.length > 0 && (
                <div style={s.section}>
                  <div style={s.sectionTitle}>Active Products</div>
                  {customer.products.map((p) => (
                    <div key={p.id} style={s.txRow}>
                      <span>{p.product_name}</span>
                      <span style={{ color: '#64748b' }}>{p.plan_tier}</span>
                    </div>
                  ))}
                </div>
              )}

              {customer.transactions?.length > 0 && (
                <div style={s.section}>
                  <div style={s.sectionTitle}>Recent Transactions</div>
                  {customer.transactions.slice(0, 8).map((t) => (
                    <div key={t.id} style={s.txRow}>
                      <span>{t.created_at?.slice(0, 10)} — {t.description || t.type}</span>
                      <span style={{ color: t.type === 'refund' ? '#f87171' : '#4ade80' }}>
                        {t.type === 'refund' ? '-' : ''}${t.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {customer.recentInteractions?.length > 0 && (
                <div style={s.section}>
                  <div style={s.sectionTitle}>Past Interactions</div>
                  {customer.recentInteractions.map((i) => (
                    <div key={i.id} style={{ ...s.txRow, flexDirection: 'column', gap: 2 }}>
                      <span style={{ color: '#64748b', fontSize: 11 }}>{i.started_at?.slice(0, 10)}</span>
                      <span style={{ fontSize: 12, color: '#94a3b8' }}>{i.summary || 'No summary'}</span>
                    </div>
                  ))}
                </div>
              )}

              <div style={s.changeRow}>
                <button style={s.linkBtn} onClick={() => onCustomerChange(null)}>
                  Change customer
                </button>
                <button style={s.linkBtn} onClick={() => setBrowserOpen(true)}>
                  Browse all
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {browserOpen && (
        <CustomerBrowser
          onSelect={onCustomerChange}
          onClose={() => setBrowserOpen(false)}
        />
      )}
    </>
  );
}
