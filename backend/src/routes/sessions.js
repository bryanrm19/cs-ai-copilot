/**
 * Session management REST API.
 *
 * POST /api/sessions/start    — start a session (voice or text mode)
 * POST /api/sessions/message  — inject a manually typed transcript segment (text mode)
 * POST /api/sessions/end      — end session, generate summary, persist
 */

import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { createSession, getSession, deleteSession, appendTranscript, updateSession } from '../sessions/store.js';
import { startTranscription, stopTranscription } from '../transcription/deepgramClient.js';
import { lookupCustomerByPhone } from '../customer/adapter.js';
import { generateCallSummary } from '../ai/synthesis.js';
import { maybeRunTopicDetection } from '../ai/topicDetector.js';
import { maybeRunActionDetection } from '../ai/actionDetector.js';
import { runAgentLoop } from '../ai/agentLoop.js';
import { emitToCall } from '../websocket/server.js';
import { query } from '../config/db.js';

export const sessionsRouter = Router();

// ─── Start session ────────────────────────────────────────────────────────────

sessionsRouter.post('/start', async (req, res) => {
  const { customerPhone, mode = 'voice' } = req.body;
  const sessionId = uuid();

  await createSession(sessionId, { callerPhone: customerPhone || '', mode });

  // Only open Deepgram for voice mode
  if (mode === 'voice') {
    startTranscription(sessionId);
  }

  // Optional async customer lookup
  if (customerPhone) {
    lookupCustomerByPhone(customerPhone)
      .then((customer) => {
        if (customer) {
          updateSession(sessionId, { customerId: customer.id });
          emitToCall(sessionId, 'customer:loaded', { customer });
        }
      })
      .catch((err) => console.error('[sessions] customer lookup error', err));
  }

  console.log(`[sessions] started session ${sessionId} (mode: ${mode})`);
  res.json({ sessionId, mode });
});

// ─── Inject manual transcript segment (text mode) ─────────────────────────────

sessionsRouter.post('/message', async (req, res) => {
  const { sessionId, speaker, text } = req.body;
  if (!sessionId || !speaker || !text?.trim()) {
    return res.status(400).json({ error: 'sessionId, speaker, and text are required' });
  }
  console.log("Processing new message");
  const segment = {
    speaker,
    text: text.trim(),
    ts: new Date().toISOString(),
    final: true,
  };

  // Emit to agent UI immediately
  console.log("Emiting trancscript segment " + segment.text);

  emitToCall(sessionId, 'transcript:segment', segment);

  // Persist and run AI pipelines in parallel
  console.log("Appending transcript");
 const session = await appendTranscript(sessionId, segment);
  if (session) {
    maybeRunTopicDetection(sessionId, session).catch((err) =>
      console.error('[sessions] topic detection error', err)
    );
    maybeRunActionDetection(sessionId, session).catch((err) =>
      console.error('[sessions] action detection error', err)
    );
    runAgentLoop(sessionId, session).catch((err) =>
      console.error('[sessions] agent loop error', err)
    );
  }

  console.log("Returning OK");
  res.json({ ok: true });
});

// ─── End session ──────────────────────────────────────────────────────────────

sessionsRouter.post('/end', async (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ error: 'sessionId required' });

  stopTranscription(sessionId); // no-op if text mode (no Deepgram connection)
  const session = await getSession(sessionId);

  if (session && session.transcript.length > 0) {
    try {
      const summary = await generateCallSummary(session.transcript);

      await query(
        `INSERT INTO interaction_history (customer_id, call_sid, started_at, ended_at, summary, transcript, topics)
         VALUES ($1, $2, $3, NOW(), $4, $5, $6)`,
        [
          session.customerId || null,
          sessionId,
          session.startTime,
          summary.text,
          JSON.stringify(session.transcript),
          summary.topics || [],
        ]
      );

      emitToCall(sessionId, 'call:ended', { summary });
    } catch (err) {
      console.error('[sessions] post-session summary error', err);
    }
  }

  await deleteSession(sessionId);
  console.log(`[sessions] ended session ${sessionId}`);
  res.json({ ok: true });
});
