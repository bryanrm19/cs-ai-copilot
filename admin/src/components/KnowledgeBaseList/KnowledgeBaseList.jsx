import React, { useEffect, useState } from 'react';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

const s = {
  box: { background: '#1e293b', borderRadius: 10, padding: 24 },
  title: { fontSize: 15, fontWeight: 700, color: '#f1f5f9', marginBottom: 12 },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: '#64748b', padding: '6px 8px', borderBottom: '1px solid #334155' },
  td: { fontSize: 13, color: '#cbd5e1', padding: '8px 8px', borderBottom: '1px solid #1e293b' },
  deleteBtn: { padding: '3px 10px', background: 'transparent', border: '1px solid #7f1d1d', color: '#f87171', borderRadius: 5, cursor: 'pointer', fontSize: 12 },
  empty: { color: '#475569', fontSize: 13, padding: 16, textAlign: 'center' },
};

export default function KnowledgeBaseList({ refreshKey }) {
  const [docs, setDocs] = useState([]);

  async function load() {
    const res = await fetch(`${BACKEND_URL}/api/knowledge`);
    const data = await res.json();
    setDocs(data);
  }

  useEffect(() => { load(); }, [refreshKey]);

  async function deleteDoc(id) {
    if (!confirm('Delete this document and all its indexed chunks?')) return;
    await fetch(`${BACKEND_URL}/api/knowledge/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div style={s.box}>
      <div style={s.title}>Indexed Documents</div>
      {docs.length === 0 ? (
        <p style={s.empty}>No documents indexed yet.</p>
      ) : (
        <table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Name</th>
              <th style={s.th}>Type</th>
              <th style={s.th}>Chunks</th>
              <th style={s.th}>Uploaded</th>
              <th style={s.th}></th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td style={s.td}>{d.name}</td>
                <td style={s.td}>{d.mime_type.split('/').pop()}</td>
                <td style={s.td}>{d.chunk_count}</td>
                <td style={s.td}>{d.uploaded_at?.slice(0, 10)}</td>
                <td style={s.td}>
                  <button style={s.deleteBtn} onClick={() => deleteDoc(d.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
