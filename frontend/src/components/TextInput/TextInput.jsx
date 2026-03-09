import React, { useRef, useState } from 'react';

const SPEAKERS = ['Customer', 'Agent'];

const s = {
  panel: {
    borderTop: '1px solid #1e293b',
    background: '#0f172a',
    padding: '10px 14px',
    display: 'flex',
    gap: 8,
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  speakerGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    flexShrink: 0,
  },
  speakerLabel: {
    fontSize: 10, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: 1, color: '#475569', marginBottom: 2,
  },
  speakerToggle: {
    display: 'flex', borderRadius: 6, overflow: 'hidden',
    border: '1px solid #334155',
  },
  speakerBtn: (active, speaker) => ({
    padding: '5px 12px', fontSize: 12, fontWeight: 600,
    cursor: 'pointer', border: 'none',
    background: active
      ? (speaker === 'Customer' ? '#1e3a5f' : '#2d1b4e')
      : 'transparent',
    color: active
      ? (speaker === 'Customer' ? '#38bdf8' : '#a78bfa')
      : '#475569',
    transition: 'background 0.15s, color 0.15s',
  }),
  inputWrap: { flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
  inputLabel: {
    fontSize: 10, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: 1, color: '#475569',
  },
  textarea: {
    width: '100%', background: '#1e293b', border: '1px solid #334155',
    borderRadius: 6, padding: '8px 10px', color: '#f1f5f9', fontSize: 13,
    resize: 'none', outline: 'none', lineHeight: 1.5, fontFamily: 'inherit',
  },
  sendBtn: (hasText) => ({
    padding: '8px 18px', border: 'none', borderRadius: 6,
    fontSize: 13, fontWeight: 600, alignSelf: 'flex-end', flexShrink: 0,
    background: hasText ? '#1d4ed8' : '#1e293b',
    color: hasText ? '#fff' : '#334155',
    cursor: hasText ? 'pointer' : 'not-allowed',
    transition: 'background 0.15s',
  }),
  hint: { fontSize: 11, color: '#334155', marginTop: 2 },
};

export default function TextInput({ onSend }) {
  const [speaker, setSpeaker] = useState('Customer');
  const [text, setText] = useState('');
  const textareaRef = useRef(null);

  function handleKeyDown(e) {
    // Submit on Enter (without Shift)
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(speaker, trimmed);
    setText('');
    textareaRef.current?.focus();
  }

  return (
    <div style={s.panel}>
      {/* Speaker toggle */}
      <div style={s.speakerGroup}>
        <div style={s.speakerLabel}>Speaker</div>
        <div style={s.speakerToggle}>
          {SPEAKERS.map((sp) => (
            <button
              key={sp}
              style={s.speakerBtn(speaker === sp, sp)}
              onClick={() => setSpeaker(sp)}
            >
              {sp}
            </button>
          ))}
        </div>
      </div>

      {/* Text input */}
      <div style={s.inputWrap}>
        <div style={s.inputLabel}>Type message</div>
        <textarea
          ref={textareaRef}
          style={s.textarea}
          rows={2}
          placeholder={`Type what the ${speaker.toLowerCase()} said... (Enter to send)`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
        />
        <div style={s.hint}>Enter to send · Shift+Enter for new line</div>
      </div>

      {/* Send button */}
      <button style={s.sendBtn(!!text.trim())} onClick={submit} disabled={!text.trim()}>
        Send
      </button>
    </div>
  );
}
