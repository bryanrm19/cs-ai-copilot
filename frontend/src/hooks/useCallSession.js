/**
 * useCallSession
 *
 * Manages Socket.io connection, live call state, and input mode.
 *
 * Two input modes:
 *   'voice' — browser microphone captured via ScriptProcessorNode → Int16 PCM → Socket.io
 *   'text'  — agent types messages manually; POST /api/sessions/message handles AI pipeline
 *
 * Action detection events (emitted by backend after each message):
 *   action:query_result   — query was auto-executed; results ready to display
 *   action:update_pending — proposed record change; agent must confirm before it's applied
 *
 * Usage:
 *   const {
 *     transcript, customer, setCustomer,
 *     infoCards, suggestedResponse, callEnded,
 *     sessionId, mode, active,
 *     queryResult, pendingUpdate, updateResult,
 *     startSession, stopSession, sendTextMessage,
 *     confirmUpdate, dismissAction,
 *   } = useCallSession();
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
const SAMPLE_RATE = 16000;
const BUFFER_SIZE = 4096;

export function useCallSession() {
  const socketRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const streamRef = useRef(null);
  const sessionIdRef = useRef(null); // stable ref used inside audio callbacks

  const [sessionId, setSessionId] = useState(null);
  const [mode, setMode] = useState('voice'); // 'voice' | 'text'
  const [active, setActive] = useState(false); // session is running
  const [transcript, setTranscript] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [infoCards, setInfoCards] = useState([]);
  const [suggestedResponse, setSuggestedResponse] = useState('');
  const [callEnded, setCallEnded] = useState(null);

  // Action detection state
  const [queryResult, setQueryResult] = useState(null);   // { queryType, title, data }
  const [pendingUpdate, setPendingUpdate] = useState(null); // { updateTarget, customerId, field, label, currentValue, newValue, productId, productName }
  const [updateResult, setUpdateResult] = useState(null);  // { success, message }

  // Field verification indicators: { name, email, phone, account_number } → 'verified' | 'failed' | undefined
  const [fieldVerifications, setFieldVerifications] = useState({});

  // Initialise Socket.io once on mount
  useEffect(() => {
    const socket = io(BACKEND_URL, { transports: ['websocket'] });
    socketRef.current = socket;

    socket.on('transcript:segment', ({ speaker, text, ts, final }) => {
      setTranscript((prev) => {
        if (!final && prev.length > 0) {
          const last = prev[prev.length - 1];
          if (last.speaker === speaker && !last.final) {
            return [...prev.slice(0, -1), { speaker, text, ts, final }];
          }
        }
        return [...prev, { speaker, text, ts, final: final !== false }];
      });
    });

    socket.on('customer:loaded', ({ customer }) => setCustomer(customer));

    socket.on('ai:update', ({ infoCards, suggestedResponse }) => {
      // Merge: only update fields that are present in the payload.
      // agentLoop emits only suggestedResponse; topicDetector emits both.
      // This prevents agentLoop from clearing infoCards set by topicDetector.
      if (infoCards !== undefined) setInfoCards(infoCards || []);
      if (suggestedResponse !== undefined) setSuggestedResponse(suggestedResponse || '');
    });

    socket.on('call:ended', ({ summary }) => setCallEnded(summary));

    // ── Action detection events ──────────────────────────────────────────────

    socket.on('action:query_result', (payload) => {
      setPendingUpdate(null);
      setUpdateResult(null);
      setQueryResult(payload);
    });

    socket.on('action:update_pending', (payload) => {
      setQueryResult(null);
      setUpdateResult(null);
      setPendingUpdate(payload);
    });

    socket.on('verification:update', (verifs) => setFieldVerifications(verifs));

    return () => socket.disconnect();
  }, []);

  // ─── Start session (voice or text) ──────────────────────────────────────────

  const startSession = useCallback(async (customerPhone = '', inputMode = 'voice') => {
    const socket = socketRef.current;
    if (!socket) return;

    setMode(inputMode);

    // Create session on backend
    const res = await fetch(`${BACKEND_URL}/api/sessions/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerPhone, mode: inputMode }),
    });
    const { sessionId: sid } = await res.json();

    setSessionId(sid);
    sessionIdRef.current = sid;

    // Reset state for new session
    setTranscript([]);
    setCustomer(null);
    setInfoCards([]);
    setSuggestedResponse('');
    setCallEnded(null);
    setQueryResult(null);
    setPendingUpdate(null);
    setUpdateResult(null);
    setFieldVerifications({});

    // Join the Socket.io room for this session
    socket.emit('session:join', { sessionId: sid });

    if (inputMode === 'voice') {
      // Request microphone and start audio pipeline
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = micStream;

      const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(micStream);
      const processor = audioCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const float32 = e.inputBuffer.getChannelData(0);
        const int16 = new Int16Array(float32.length);
        for (let i = 0; i < float32.length; i++) {
          int16[i] = Math.max(-32768, Math.min(32767, float32[i] * 32768));
        }
        socket.emit('audio:chunk', { sessionId: sessionIdRef.current, data: int16.buffer });
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);
    }

    setActive(true);
  }, []);

  // ─── Stop session ────────────────────────────────────────────────────────────

  const stopSession = useCallback(async () => {
    const sid = sessionIdRef.current;

    // Tear down audio pipeline (voice mode only, safe to call in text mode too)
    processorRef.current?.disconnect();
    processorRef.current = null;
    audioCtxRef.current?.close();
    audioCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    setActive(false);

    // Notify backend to generate summary and clean up
    if (sid) {
      await fetch(`${BACKEND_URL}/api/sessions/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid }),
      });
    }
  }, []);

  // ─── Send a manual text message (text mode) ──────────────────────────────────

  const sendTextMessage = useCallback(async (speaker, text) => {
    const sid = sessionIdRef.current;
    if (!sid || !text?.trim()) return;
    await fetch(`${BACKEND_URL}/api/sessions/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sid, speaker, text }),
    });
    // Clear suggested response after agent sends a response
    if (speaker === 'Agent') {
      setSuggestedResponse('');
    }
  }, []);

  // ─── Confirm a pending update ─────────────────────────────────────────────────

  const confirmUpdate = useCallback(async (update) => {
    const { updateTarget, customerId, field, newValue, productId, label } = update;

    const url = updateTarget === 'product'
      ? `${BACKEND_URL}/api/customers/${customerId}/products/${productId}`
      : `${BACKEND_URL}/api/customers/${customerId}`;

    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ field, newValue }),
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Update failed');

      // Refresh customer profile so the panel reflects the new value
      const refreshed = await fetch(`${BACKEND_URL}/api/customers/${customerId}`);
      if (refreshed.ok) {
        const freshCustomer = await refreshed.json();
        setCustomer(freshCustomer);
      }

      setPendingUpdate(null);
      setUpdateResult({ success: true, message: `${label} updated successfully.` });
    } catch (err) {
      setUpdateResult({ success: false, message: err.message || 'Update failed.' });
    }
  }, []);

  // ─── Dismiss any active action card ──────────────────────────────────────────

  const dismissAction = useCallback(() => {
    setQueryResult(null);
    setPendingUpdate(null);
    setUpdateResult(null);
  }, []);

  return {
    transcript,
    customer, setCustomer,
    infoCards,
    suggestedResponse,
    callEnded,
    sessionId,
    mode, setMode,
    active,
    queryResult,
    pendingUpdate,
    updateResult,
    fieldVerifications,
    startSession,
    stopSession,
    sendTextMessage,
    confirmUpdate,
    dismissAction,
  };
}
