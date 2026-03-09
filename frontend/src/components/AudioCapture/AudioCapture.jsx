import React, { useState } from 'react';

const s = {
  bar: {
    display: 'flex', alignItems: 'center', gap: 14,
    padding: '0 16px', height: 48,
    background: '#0f172a', borderBottom: '1px solid #1e293b', flexShrink: 0,
  },
  title: { fontSize: 14, fontWeight: 700, color: '#f1f5f9', letterSpacing: 0.5 },
  dot: (active) => ({
    width: 8, height: 8, borderRadius: '50%',
    background: active ? '#ef4444' : '#475569',
    boxShadow: active ? '0 0 6px #ef4444' : 'none',
    animation: active ? 'pulse 1.5s infinite' : 'none',
  }),
  modeSwitcher: {
    display: 'flex', borderRadius: 6, overflow: 'hidden',
    border: '1px solid #334155', flexShrink: 0,
  },
  modeBtn: (active) => ({
    padding: '4px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', border: 'none',
    background: active ? '#1d4ed8' : 'transparent',
    color: active ? '#fff' : '#64748b',
    transition: 'background 0.15s, color 0.15s',
  }),
  phoneInput: {
    background: '#1e293b', border: '1px solid #334155', borderRadius: 6,
    padding: '5px 10px', color: '#f1f5f9', fontSize: 13, width: 175, outline: 'none',
  },
  startBtn: (mode) => ({
    padding: '6px 16px', border: 'none', borderRadius: 6,
    fontSize: 13, fontWeight: 600, cursor: 'pointer',
    background: mode === 'voice' ? '#16a34a' : '#0ea5e9',
    color: '#fff',
  }),
  stopBtn: {
    padding: '6px 16px', background: '#dc2626', color: '#fff',
    border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  status: (active, mode) => ({
    fontSize: 12, marginLeft: 2,
    color: active ? (mode === 'voice' ? '#f87171' : '#38bdf8') : '#64748b',
  }),
  sessionId: { fontSize: 11, color: '#475569', fontFamily: 'monospace' },
  divider: { width: 1, height: 20, background: '#1e293b', margin: '0 2px' },
};

// Inject pulse keyframe once
if (typeof document !== 'undefined' && !document.getElementById('pulse-style')) {
  const style = document.createElement('style');
  style.id = 'pulse-style';
  style.textContent = '@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }';
  document.head.appendChild(style);
}

export default function AudioCapture({ mode, onModeChange, onSessionStart, onSessionEnd, sessionId, active }) {
  const [customerPhone, setCustomerPhone] = useState('');

  const statusLabel = active
    ? (mode === 'voice' ? 'Recording' : 'Text session active')
    : 'Idle';

  return (
    <div style={s.bar}>
      <div style={s.title}>CS Assistant</div>
      <div style={s.dot(active)} />
      <span style={s.status(active, mode)}>{statusLabel}</span>

      <div style={s.divider} />

      {/* Mode toggle — only visible when not active */}
      {!active && (
        <div style={s.modeSwitcher}>
          <button
            style={s.modeBtn(mode === 'voice')}
            onClick={() => onModeChange('voice')}
          >
            Voice
          </button>
          <button
            style={s.modeBtn(mode === 'text')}
            onClick={() => onModeChange('text')}
          >
            Text
          </button>
        </div>
      )}

      {/* Pre-session controls */}
      {!active && (
        <>
          <input
            style={s.phoneInput}
            placeholder="Customer phone (optional)"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
          />
          <button style={s.startBtn(mode)} onClick={() => onSessionStart(customerPhone, mode)}>
            {mode === 'voice' ? 'Start Recording' : 'Start Text Session'}
          </button>
        </>
      )}

      {/* Active session controls */}
      {active && (
        <>
          {sessionId && <span style={s.sessionId}>{sessionId.slice(0, 8)}…</span>}
          <button style={s.stopBtn} onClick={onSessionEnd}>
            {mode === 'voice' ? 'Stop Recording' : 'End Session'}
          </button>
        </>
      )}
    </div>
  );
}
