/**
 * CallSession store backed by Redis.
 *
 * A session is created when Twilio fires the voice webhook and destroyed when
 * the call status webhook fires "completed".
 *
 * Shape:
 * {
 *   callSid:      string,
 *   agentId:      string,        // Socket.io socket ID of the connected agent
 *   callerPhone:  string,
 *   customerId:   string | null,
 *   startTime:    ISO string,
 *   transcript:   Array<{ speaker, text, ts }>,
 *   lastTopics:   string[],      // topics from the last AI analysis
 * }
 */

import { redis } from '../config/redis.js';

const TTL = 60 * 60 * 4; // 4 hours — longer than any reasonable call

function key(callSid) {
  return `session:${callSid}`;
}

export async function createSession(callSid, data) {
  const session = {
    callSid,
    agentId: null,
    callerPhone: data.callerPhone || '',
    customerId: null,
    startTime: new Date().toISOString(),
    transcript: [],
    lastTopics: [],
    ...data,
  };
  await redis.setex(key(callSid), TTL, JSON.stringify(session));
  return session;
}

export async function getSession(callSid) {
  const raw = await redis.get(key(callSid));
  return raw ? JSON.parse(raw) : null;
}

export async function updateSession(callSid, patch) {
  const session = await getSession(callSid);
  if (!session) return null;
  const updated = { ...session, ...patch };
  await redis.setex(key(callSid), TTL, JSON.stringify(updated));
  return updated;
}

export async function appendTranscript(callSid, segment) {
  const session = await getSession(callSid);
  if (!session) return null;
  session.transcript.push(segment);
  console.log(JSON.stringify(session));
  await redis.setex(key(callSid), TTL, JSON.stringify(session));
  return session;
}

export async function deleteSession(callSid) {
  await redis.del(key(callSid));
}
