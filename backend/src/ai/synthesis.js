/**
 * Claude synthesis calls.
 *
 * synthesizeInsights  — given KB results + customer records, produce info cards
 *                       and a suggested agent response.
 * generateCallSummary — given the full transcript, produce a structured summary.
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/env.js';

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

/** Strip markdown code fences before JSON.parse — models sometimes add them despite instructions. */
function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned);
}

export async function synthesizeInsights({
  transcript,
  topics,
  entities,
  kbResults,
  customerResults,
  customerIdentified = false,
}) {
  const transcriptText = transcript
    .map((s) => `${s.speaker.toUpperCase()}: ${s.text}`)
    .join('\n');

  const kbSection =
    kbResults.length > 0
      ? kbResults
          .map((r, i) => `[KB ${i + 1}] Source: ${r.documentName}\n${r.content}`)
          .join('\n\n')
      : 'No knowledge base results found.';

  const customerSection =
    customerResults.length > 0
      ? customerResults
          .map(
            (t) =>
              `Transaction: ${t.type} $${t.amount} — ${t.description} (${t.status}) on ${t.created_at?.toISOString?.()?.slice(0, 10) ?? t.created_at}`
          )
          .join('\n')
      : customerIdentified
        ? 'No matching transactions found for this customer.'
        : 'Customer not yet identified — do not generate any card about customer records.';

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system:
      'You are an AI assistant helping a customer service agent during a live call. ' +
      'Be concise and factual. Respond only with valid JSON, no explanation.',
    messages: [
      {
        role: 'user',
        content:
          `Topics being discussed: ${topics.join(', ')}\n` +
          `Entities mentioned: ${entities.join(', ')}\n\n` +
          `Recent conversation:\n${transcriptText}\n\n` +
          `Knowledge base results:\n${kbSection}\n\n` +
          `Customer records:\n${customerSection}\n\n` +
          'Return JSON with this shape:\n' +
          '{\n' +
          '  "infoCards": [\n' +
          '    { "title": string, "content": string, "source": string, "type": "knowledge" | "record" }\n' +
          '  ],\n' +
          '  "suggestedResponse": string\n' +
          '}\n' +
          'infoCards should have at most 3 entries — the most relevant only. ' +
          'suggestedResponse should be a natural-language reply the agent could say directly to the customer.',
      },
    ],
  });

  try {
    return parseJson(message.content[0].text);
  } catch {
    return { infoCards: [], suggestedResponse: '' };
  }
}

export async function generateCallSummary(transcript) {
  const transcriptText = transcript
    .map((s) => `${s.speaker.toUpperCase()}: ${s.text}`)
    .join('\n');

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 512,
    system:
      'You are a customer service quality analyst. Respond only with valid JSON.',
    messages: [
      {
        role: 'user',
        content:
          `Call transcript:\n${transcriptText}\n\n` +
          'Generate a structured call summary. Return JSON:\n' +
          '{\n' +
          '  "text": string,       // 2-4 sentence plain-English summary\n' +
          '  "issue": string,      // main customer issue in one sentence\n' +
          '  "resolution": string, // how it was resolved (or "unresolved")\n' +
          '  "followUpActions": string[], // list of next steps if any\n' +
          '  "topics": string[]    // topic tags for searchability\n' +
          '}',
      },
    ],
  });

  try {
    return parseJson(message.content[0].text);
  } catch {
    return { text: 'Summary unavailable.', topics: [] };
  }
}
