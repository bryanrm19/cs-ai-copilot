import React from 'react';

const s = {
  container: { padding: '10px 14px' },
  header: { fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1, color: '#64748b', marginBottom: 10 },
  grid: { display: 'flex', gap: 10, flexWrap: 'wrap' },
  card: (type) => ({
    flex: '1 1 220px',
    background: '#1e293b',
    borderRadius: 8,
    padding: '10px 12px',
    borderLeft: `3px solid ${type === 'knowledge' ? '#0ea5e9' : '#a78bfa'}`,
  }),
  typeBadge: (type) => ({
    fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1,
    color: type === 'knowledge' ? '#38bdf8' : '#c4b5fd',
    marginBottom: 4,
  }),
  title: { fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 4 },
  content: { fontSize: 12, color: '#94a3b8', lineHeight: 1.6 },
  source: { fontSize: 10, color: '#475569', marginTop: 6 },
  empty: { color: '#475569', fontSize: 13 },
};

export default function InfoCards({ infoCards }) {
  if (!infoCards || infoCards.length === 0) {
    return (
      <div style={s.container}>
        <div style={s.header}>Proactive Info</div>
        <p style={s.empty}>Cards will appear here as topics are detected...</p>
      </div>
    );
  }

  return (
    <div style={s.container}>
      <div style={s.header}>Proactive Info</div>
      <div style={s.grid}>
        {infoCards.map((card, i) => (
          <div key={i} style={s.card(card.type)}>
            <div style={s.typeBadge(card.type)}>
              {card.type === 'knowledge' ? 'Knowledge Base' : 'Customer Record'}
            </div>
            <div style={s.title}>{card.title}</div>
            <div style={s.content}>{card.content}</div>
            {card.source && <div style={s.source}>Source: {card.source}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
