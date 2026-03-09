import React, { useState } from 'react';

const s = {
  container: { padding: '10px 14px', borderTop: '1px solid #1e293b' },
  header: { fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: '#64748b', marginBottom: 8 },
  row: { display: 'flex', gap: 10, alignItems: 'flex-start' },
  text: { flex: 1, fontSize: 13, color: '#cbd5e1', lineHeight: 1.6, background: '#1e293b', borderRadius: 8, padding: '10px 12px' },
  respondBtn: (sent) => ({
    padding: '8px 14px', borderRadius: 6, border: 'none', cursor: 'pointer',
    background: sent ? '#14532d' : '#1d4ed8', color: sent ? '#4ade80' : '#fff',
    fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
    transition: 'background 0.2s',
  }),
  empty: { color: '#475569', fontSize: 13 },
};

export default function SuggestedResponses({ suggestedResponse, onRespond }) {
  const [sent, setSent] = useState(false);

  function handleRespond() {
    if (!onRespond || !suggestedResponse) return;
    onRespond(suggestedResponse);
    setSent(true);
    setTimeout(() => setSent(false), 2000);
  }

  return (
    <div style={s.container}>
      <div style={s.header}>Suggested Response</div>
      {!suggestedResponse ? (
        <p style={s.empty}>Suggested response will appear after topic detection...</p>
      ) : (
        <div style={s.row}>
          <div style={s.text}>{suggestedResponse}</div>
          {onRespond && (
            <button style={s.respondBtn(sent)} onClick={handleRespond}>
              {sent ? 'Sent!' : 'Respond'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
