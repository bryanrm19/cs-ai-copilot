import React, { useState } from 'react';
import { useCallSession } from './hooks/useCallSession.js';
import AudioCapture from './components/AudioCapture/AudioCapture.jsx';
import TextInput from './components/TextInput/TextInput.jsx';
import ActionPanel from './components/ActionPanel/ActionPanel.jsx';
import CallTranscript from './components/CallTranscript/CallTranscript.jsx';
import CustomerProfile from './components/CustomerProfile/CustomerProfile.jsx';
import InfoCards from './components/InfoCards/InfoCards.jsx';
import SuggestedResponses from './components/SuggestedResponses/SuggestedResponses.jsx';

const layout = {
  app: { height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  main: { flex: 1, display: 'grid', gridTemplateColumns: '280px 1fr', overflow: 'hidden' },
  leftPanel: { borderRight: '1px solid #1e293b', display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  rightPanel: { display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  transcriptArea: { flex: 1, overflow: 'hidden' },
  bottomArea: { flexShrink: 0, borderTop: '1px solid #1e293b' },
  infoRow: { borderBottom: '1px solid #1e293b', overflowX: 'auto' },
  summaryOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
  },
  summaryBox: {
    background: '#1e293b', borderRadius: 12, padding: 24, maxWidth: 520, width: '90%',
  },
  dismissBtn: {
    marginTop: 16, padding: '7px 16px', background: '#334155', color: '#f1f5f9',
    border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer',
  },
};

export default function App() {
  const {
    transcript, customer, setCustomer,
    infoCards, suggestedResponse, callEnded,
    sessionId, mode, setMode, active,
    queryResult, pendingUpdate, updateResult,
    fieldVerifications,
    startSession, stopSession, sendTextMessage,
    confirmUpdate, dismissAction,
  } = useCallSession();

  const [dismissedSummary, setDismissedSummary] = useState(false);

  async function handleStart(customerPhone) {
    setDismissedSummary(false);
    try {
      await startSession(customerPhone, mode);
    } catch (err) {
      console.error('Failed to start session:', err);
      alert(`Could not start session: ${err.message}`);
    }
  }

  return (
    <div style={layout.app}>
      {/* Top bar — audio capture controls */}
      <AudioCapture
        onSessionStart={handleStart}
        onSessionEnd={stopSession}
        sessionId={sessionId}
        active={active}
        mode={mode}
        onModeChange={setMode}
      />

      {/* Main layout */}
      <div style={layout.main}>
        {/* Left: customer profile */}
        <div style={layout.leftPanel}>
          <CustomerProfile customer={customer} onCustomerChange={setCustomer} fieldVerifications={fieldVerifications} />
        </div>

        {/* Right: transcript + info cards + suggestion */}
        <div style={layout.rightPanel}>
          <div style={layout.transcriptArea}>
            <CallTranscript transcript={transcript} />
          </div>
          <div style={layout.bottomArea}>
            <ActionPanel
              queryResult={queryResult}
              pendingUpdate={pendingUpdate}
              updateResult={updateResult}
              onConfirmUpdate={confirmUpdate}
              onDismiss={dismissAction}
            />
            <div style={layout.infoRow}>
              <InfoCards infoCards={infoCards} />
            </div>
            <SuggestedResponses
              suggestedResponse={suggestedResponse}
              onRespond={active ? (text) => sendTextMessage('Agent', text) : null}
            />
            {mode === 'text' && active && (
              <TextInput onSend={sendTextMessage} />
            )}
          </div>
        </div>
      </div>

      {/* Post-call summary overlay */}
      {callEnded && !dismissedSummary && (
        <div style={layout.summaryOverlay}>
          <div style={layout.summaryBox}>
            <h2 style={{ color: '#f1f5f9', marginBottom: 12 }}>Session Summary</h2>
            <p style={{ color: '#94a3b8', fontSize: 14, lineHeight: 1.7, marginBottom: 10 }}>
              {callEnded.text}
            </p>
            {callEnded.issue && (
              <p style={{ fontSize: 13, color: '#cbd5e1' }}><strong>Issue:</strong> {callEnded.issue}</p>
            )}
            {callEnded.resolution && (
              <p style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4 }}><strong>Resolution:</strong> {callEnded.resolution}</p>
            )}
            {callEnded.followUpActions?.length > 0 && (
              <>
                <p style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8', marginTop: 10 }}>Follow-up actions:</p>
                <ul style={{ paddingLeft: 18 }}>
                  {callEnded.followUpActions.map((a, i) => (
                    <li key={i} style={{ fontSize: 13, color: '#cbd5e1' }}>{a}</li>
                  ))}
                </ul>
              </>
            )}
            <button style={layout.dismissBtn} onClick={() => setDismissedSummary(true)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
