/**
 * Deepgram real-time streaming client.
 *
 * One Deepgram LiveTranscription connection per active session.
 * Audio arrives as raw Int16 PCM (linear16) at 16 kHz captured from the
 * agent's browser microphone and forwarded via Socket.io binary frames.
 */

import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';
import { config } from '../config/env.js';
import { appendTranscript } from '../sessions/store.js';
import { emitToCall } from '../websocket/server.js';
import { maybeRunTopicDetection } from '../ai/topicDetector.js';
import { maybeRunActionDetection } from '../ai/actionDetector.js';
import { runAgentLoop } from '../ai/agentLoop.js';

const deepgram = createClient(config.deepgramApiKey);

// Map of sessionId → Deepgram live connection
const activeSessions = new Map();

export function startTranscription(sessionId) {
  if (activeSessions.has(sessionId)) return;

  const connection = deepgram.listen.live({
    model: 'nova-2',
    language: 'en-US',
    encoding: 'linear16',
    sample_rate: 16000,
    channels: 1,
    punctuate: true,
    interim_results: true,
    utterance_end_ms: 1000,
    diarize: true,
    smart_format: true,
  });

  connection.on(LiveTranscriptionEvents.Open, () => {
    console.log(`[deepgram] connection open for session ${sessionId}`);
  });

  connection.on(LiveTranscriptionEvents.Transcript, async (data) => {
    const alt = data.channel?.alternatives?.[0];
    if (!alt || !alt.transcript) return;

    const isFinal = data.is_final;
    const text = alt.transcript.trim();
    if (!text) return;

    // Use diarize word-level speaker field; fall back to 0 for single speaker
    const speakerNum = alt.words?.[0]?.speaker ?? 0;
    const speaker = `Speaker ${speakerNum + 1}`;

    const segment = { speaker, text, ts: new Date().toISOString(), final: isFinal };

    // Stream all segments (including partials) to the UI
    emitToCall(sessionId, 'transcript:segment', segment);

    // Only persist and run AI on final segments
    if (isFinal) {
      const session = await appendTranscript(sessionId, segment);
      if (session) {
        maybeRunTopicDetection(sessionId, session).catch((err) =>
          console.error('[deepgram] topic detection error', err)
        );
        maybeRunActionDetection(sessionId, session).catch((err) =>
          console.error('[deepgram] action detection error', err)
        );
        runAgentLoop(sessionId, session).catch((err) =>
          console.error('[deepgram] agent loop error', err)
        );
      }
    }
  });

  connection.on(LiveTranscriptionEvents.Error, (err) => {
    console.error(`[deepgram] error for session ${sessionId}:`, err);
  });

  connection.on(LiveTranscriptionEvents.Close, () => {
    console.log(`[deepgram] connection closed for session ${sessionId}`);
    activeSessions.delete(sessionId);
  });

  activeSessions.set(sessionId, { connection });
}

export function sendAudio(sessionId, buffer) {
  const session = activeSessions.get(sessionId);
  if (!session) return;
  session.connection.send(buffer);
}

export function stopTranscription(sessionId) {
  const session = activeSessions.get(sessionId);
  if (!session) return;
  try {
    session.connection.finish();
  } catch {
    // already closed
  }
  activeSessions.delete(sessionId);
}
