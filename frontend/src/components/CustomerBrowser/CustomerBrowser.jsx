import React, { useEffect, useState, useCallback } from 'react';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
const PAGE_SIZE = 15;

const s = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 200,
  },
  modal: {
    background: '#1e293b', borderRadius: 12, width: '90%', maxWidth: 740,
    maxHeight: '85vh', display: 'flex', flexDirection: 'column',
    boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '16px 20px', borderBottom: '1px solid #334155',
  },
  title: { fontSize: 15, fontWeight: 700, color: '#f1f5f9' },
  closeBtn: {
    background: 'transparent', border: 'none', color: '#64748b',
    fontSize: 20, cursor: 'pointer', lineHeight: 1, padding: '0 4px',
  },
  searchRow: {
    padding: '12px 20px', borderBottom: '1px solid #334155',
    display: 'flex', gap: 10, alignItems: 'center',
  },
  searchInput: {
    flex: 1, background: '#0f172a', border: '1px solid #334155', borderRadius: 6,
    padding: '8px 12px', color: '#f1f5f9', fontSize: 13, outline: 'none',
  },
  clearBtn: {
    background: 'transparent', border: '1px solid #334155', borderRadius: 6,
    color: '#94a3b8', fontSize: 12, padding: '7px 12px', cursor: 'pointer',
  },
  countLabel: { fontSize: 12, color: '#475569', whiteSpace: 'nowrap' },
  tableWrap: { flex: 1, overflowY: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: {
    textAlign: 'left', fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: 1, color: '#64748b', padding: '8px 20px',
    borderBottom: '1px solid #334155', position: 'sticky', top: 0,
    background: '#1e293b',
  },
  tr: (hovered) => ({
    background: hovered ? '#0f2040' : 'transparent',
    cursor: 'pointer', transition: 'background 0.1s',
  }),
  td: { fontSize: 13, color: '#cbd5e1', padding: '10px 20px', borderBottom: '1px solid #0f172a' },
  statusBadge: (status) => ({
    display: 'inline-block', fontSize: 10, fontWeight: 700, padding: '2px 7px',
    borderRadius: 99,
    background: status === 'active' ? '#14532d' : status === 'suspended' ? '#451a03' : '#1e293b',
    color: status === 'active' ? '#4ade80' : status === 'suspended' ? '#fb923c' : '#64748b',
  }),
  footer: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 20px', borderTop: '1px solid #334155',
  },
  pageBtn: (disabled) => ({
    padding: '6px 14px', borderRadius: 6, border: '1px solid #334155',
    background: disabled ? 'transparent' : '#0f172a',
    color: disabled ? '#334155' : '#94a3b8',
    cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 13,
  }),
  pageInfo: { fontSize: 12, color: '#64748b' },
  empty: { padding: 40, textAlign: 'center', color: '#475569', fontSize: 13 },
};

export default function CustomerBrowser({ onSelect, onClose }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);

  const isSearching = searchQuery.trim().length >= 2;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  const fetchList = useCallback(async (p) => {
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/customers?page=${p}&limit=${PAGE_SIZE}`);
      const data = await res.json();
      setRows(data.rows);
      setTotal(data.total);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSearch = useCallback(async (q) => {
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/customers/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setRows(data);
      setTotal(data.length);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load + page changes (only when not searching)
  useEffect(() => {
    if (!isSearching) fetchList(page);
  }, [page, isSearching, fetchList]);

  // Search effect — debounced
  useEffect(() => {
    if (!isSearching) return;
    const t = setTimeout(() => fetchSearch(searchQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [searchQuery, isSearching, fetchSearch]);

  function handleSearchChange(e) {
    setSearchQuery(e.target.value);
    setPage(1);
  }

  function clearSearch() {
    setSearchQuery('');
    setPage(1);
  }

  async function handleSelect(customer) {
    const res = await fetch(`${BACKEND_URL}/api/customers/${customer.id}`);
    const full = await res.json();
    onSelect(full);
    onClose();
  }

  return (
    <div style={s.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={s.modal}>
        {/* Header */}
        <div style={s.header}>
          <span style={s.title}>Customer Directory</span>
          <button style={s.closeBtn} onClick={onClose}>×</button>
        </div>

        {/* Search bar */}
        <div style={s.searchRow}>
          <input
            style={s.searchInput}
            placeholder="Search by name, email, or account number..."
            value={searchQuery}
            onChange={handleSearchChange}
            autoFocus
          />
          {searchQuery && (
            <button style={s.clearBtn} onClick={clearSearch}>Clear</button>
          )}
          <span style={s.countLabel}>
            {loading ? 'Loading…' : `${total} ${isSearching ? 'result' : 'customer'}${total !== 1 ? 's' : ''}`}
          </span>
        </div>

        {/* Table */}
        <div style={s.tableWrap}>
          {rows.length === 0 && !loading ? (
            <div style={s.empty}>
              {isSearching ? 'No customers match your search.' : 'No customers found.'}
            </div>
          ) : (
            <table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>Name</th>
                  <th style={s.th}>Account</th>
                  <th style={s.th}>Email</th>
                  <th style={s.th}>Phone</th>
                  <th style={s.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    style={s.tr(hoveredId === r.id)}
                    onClick={() => handleSelect(r)}
                    onMouseEnter={() => setHoveredId(r.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <td style={{ ...s.td, fontWeight: 600, color: '#f1f5f9' }}>{r.full_name}</td>
                    <td style={{ ...s.td, fontFamily: 'monospace', fontSize: 12 }}>{r.account_number}</td>
                    <td style={s.td}>{r.email}</td>
                    <td style={s.td}>{r.phone}</td>
                    <td style={s.td}>
                      <span style={s.statusBadge(r.status)}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination — only shown when not searching */}
        {!isSearching && totalPages > 1 && (
          <div style={s.footer}>
            <button
              style={s.pageBtn(page <= 1)}
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              ← Previous
            </button>
            <span style={s.pageInfo}>Page {page} of {totalPages}</span>
            <button
              style={s.pageBtn(page >= totalPages)}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
