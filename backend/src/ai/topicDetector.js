/**
 * Topic shift detector.
 *
 * Fires after every SEGMENT_WINDOW final transcript segments.
 * Sends a sliding window of recent utterances to Claude and asks whether the
 * conversation topic has meaningfully shifted.
 *
 * If it has, triggers parallel knowledge base search + customer record lookup,
 * then calls Claude synthesis to generate info cards and a suggested response.
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/env.js';
import { searchKnowledge } from '../knowledge/vectorSearch.js';
import { getTransactionsForTopics } from '../customer/adapter.js';
import { synthesizeInsights } from './synthesis.js';
import { emitToCall } from '../websocket/server.js';
import { updateSession } from '../sessions/store.js';

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

/** Strip markdown code fences before JSON.parse — models sometimes add them despite instructions. */
function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned);
}

// Check for topic shift every N final segments (1 = every message)
const SEGMENT_WINDOW = 1;
// How many recent utterances to include in the prompt
const CONTEXT_WINDOW = 20;

export async function maybeRunTopicDetection(callSid, session) {
  console.log("+++++++In maybeRunTopicDetection");
  const finalSegments = session.transcript.filter((s) => s.final !== false);
  console.log("1 " + finalSegments.length);
  if (finalSegments.length % SEGMENT_WINDOW !== 0) return;
  console.log("2");
  if (finalSegments.length === 0) return;
  console.log("3");

  const recent = finalSegments.slice(-CONTEXT_WINDOW);
  const transcriptText = recent
    .map((s) => `${s.speaker.toUpperCase()}: ${s.text}`)
    .join('\n');
  console.log("4");

  const lastTopics = session.lastTopics || [];
  console.log("5");

  console.log("Sending to sonnet");
  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 256,
    system:
      'You are a conversation analyst for a customer service platform. ' +
      'Respond only with valid JSON, no explanation.',
    messages: [
      {
        role: 'user',
        content:
          `Previous topics discussed: ${lastTopics.length ? lastTopics.join(', ') : 'none'}\n\n` +
          `Recent conversation:\n${transcriptText}\n\n` +
          'Has the customer introduced a meaningfully new topic since the previous topics? ' +
          'Return JSON: { "shifted": boolean, "topics": string[], "entities": string[] }\n' +
          '"topics" = high-level subjects (e.g. "billing", "refund policy", "product upgrade"). ' +
          '"entities" = specific named things (e.g. "Pro Plan", "Feb 12 charge", "invoice #1042").',
      },
    ],
  });

  let parsed;
  try {
    console.log('[topicDetector] raw response:', message.content[0].text);
    parsed = parseJson(message.content[0].text);
  } catch (err) {
    console.warn('[topicDetector] failed to parse Claude JSON response:', err.message);
    return;
  }

  if (!parsed.shifted) return;

  console.log(`[topicDetector] topic shift detected for ${callSid}:`, parsed.topics);

  await updateSession(callSid, { lastTopics: parsed.topics });

  // Parallel: knowledge base search + customer record query
  const queryText = [...parsed.topics, ...parsed.entities].join(', ');
  const [kbResults, customerResults] = await Promise.all([
    searchKnowledge(queryText),
    session.customerId
      ? getTransactionsForTopics(session.customerId, parsed.entities)
      : Promise.resolve([]),
  ]);

  const { infoCards, suggestedResponse } = await synthesizeInsights({
    transcript: recent,
    topics: parsed.topics,
    entities: parsed.entities,
    kbResults,
    customerResults,
    customerIdentified: !!session.customerId,
  });

  emitToCall(callSid, 'ai:update', { infoCards, suggestedResponse });
}
