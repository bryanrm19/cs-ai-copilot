import React, { useEffect, useRef } from 'react';

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
  },
  header: {
    padding: '10px 14px',
    fontSize: 12,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#64748b',
    borderBottom: '1px solid #1e293b',
  },
  scrollArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  segment: (speaker, isFinal) => ({
    padding: '6px 10px',
    borderRadius: 8,
    fontSize: 13,
    lineHeight: 1.5,
    maxWidth: '90%',
    opacity: isFinal ? 1 : 0.6,
    alignSelf: speaker === 'agent' ? 'flex-end' : 'flex-start',
    background: speaker === 'agent' ? '#1e3a5f' : '#1e293b',
    borderLeft: speaker === 'customer' ? '3px solid #3b82f6' : 'none',
    borderRight: speaker === 'agent' ? '3px solid #8b5cf6' : 'none',
  }),
  speakerLabel: (speaker) => ({
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: speaker === 'agent' ? '#8b5cf6' : '#3b82f6',
    marginBottom: 2,
  }),
  empty: {
    color: '#475569',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 40,
  },
};

export default function CallTranscript({ transcript }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>Live Transcript</div>
      <div style={styles.scrollArea}>
        {transcript.length === 0 && (
          <p style={styles.empty}>Waiting for call audio...</p>
        )}
        {transcript.map((seg, i) => (
          <div key={i} style={styles.segment(seg.speaker, seg.final)}>
            <div style={styles.speakerLabel(seg.speaker)}>{seg.speaker}</div>
            {seg.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
