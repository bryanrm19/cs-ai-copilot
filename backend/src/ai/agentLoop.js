/**
 * Agentic conversation loop.
 *
 * Runs after EVERY final transcript segment (both voice and text modes).
 *
 * Unlike the topic detector (which fires KB search on topic shifts) this module
 * focuses purely on the conversational goal: understanding what the customer
 * wants, what has already been collected, and what is still missing — then
 * generating a suggested next response that guides the agent toward completing
 * the request step by step.
 *
 * Emitted Socket.io event:
 *   ai:update { suggestedResponse }   — merged by the frontend with existing infoCards
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/env.js';
import { getCustomerById } from '../customer/adapter.js';
import { emitToCall } from '../websocket/server.js';

const client = new Anthropic({ apiKey: config.anthropicApiKey });

function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned);
}

export async function runAgentLoop(sessionId, session) {
  const finalSegments = session.transcript.filter((s) => s.final !== false);
  if (finalSegments.length === 0) return;

  // Don't generate a new suggestion immediately after the agent speaks —
  // wait for the customer to respond first.
  const lastSegment = finalSegments[finalSegments.length - 1];
  if (lastSegment?.speaker?.toLowerCase() === 'agent') return;

  // Use the last 12 utterances so the model has full context of the exchange
  const recent = finalSegments.slice(-12);
  const transcriptText = recent.map((s) => `${s.speaker}: ${s.text}`).join('\n');

  // ── Build customer context ─────────────────────────────────────────────────
  let customerContext;

  if (session.customerId) {
    try {
      const customer = await getCustomerById(session.customerId);
      if (customer) {
        const productList = customer.products?.length
          ? customer.products.map((p) => `${p.product_name} (${p.plan_tier}, ${p.status})`).join('; ')
          : 'none';
        customerContext = [
          `Name: ${customer.full_name}`,
          `Email: ${customer.email}`,
          `Phone on file: ${customer.phone}`,
          `Account number: ${customer.account_number}`,
          `Status: ${customer.status}`,
          `Active products: ${productList}`,
        ].join('\n');
      }
    } catch {
      // proceed without customer context
    }
  } else if (session.lookupCandidate) {
    const c = session.lookupCandidate;
    if (session.nameMismatch) {
      // Strong identifier matched a record, but the customer's stated name doesn't match.
      customerContext =
        `⚠️ NAME MISMATCH: The customer said their name is "${session.nameMismatchProvided}", ` +
        `but the account located by the provided identifier belongs to "${c.full_name}".\n` +
        'DO NOT make any account changes. DO NOT confirm the account has been located.\n' +
        'The agent MUST ask the customer to confirm the full name on the account before proceeding.';
    } else {
      // Name-only match — profile is visible but NOT verified; no updates allowed.
      let failedNote = '';
      if (session.lookupFailed) {
        failedNote =
          `\nAdditionally, ${session.lookupIdentifierType} "${session.lookupIdentifier}" was tried but did NOT match any record.`;
      }
      customerContext =
        `⚠️ UNVERIFIED CANDIDATE: A record for "${c.full_name}" was found by name only — identity is NOT confirmed.\n` +
        'DO NOT make any changes to the account. DO NOT say the account has been located or verified.\n' +
        `The agent MUST ask the customer to provide their phone number or email address on file to confirm identity before proceeding.${failedNote}`;
    }
  } else if (session.lookupFailed) {
    customerContext =
      `⚠️ LOOKUP FAILED: A search using ${session.lookupIdentifierType} "${session.lookupIdentifier}" found NO matching record.\n` +
      'The agent must NOT say the account was found. Inform the customer and ask them to try a different identifier (email, phone, or account number).';
  } else {
    customerContext = 'No customer identified yet — they will need to provide an account number, email, or phone number on file.';
  }

  // ── Prompt ─────────────────────────────────────────────────────────────────
  const prompt =
    'You are an AI coach helping a customer service agent handle a live call.\n\n' +
    `Verified customer record:\n${customerContext}\n\n` +
    `Conversation so far (most recent at the bottom):\n${transcriptText}\n\n` +
    'Step 1 — Identify the customer\'s primary goal (e.g., "update phone number", "check transactions", "cancel subscription").\n' +
    'Step 2 — List what has already been provided in the conversation relevant to that goal.\n' +
    'Step 3 — List what is still needed to COMPLETE the goal.\n' +
    'Step 4 — Write the agent\'s ideal next line.\n\n' +
    'Account change policy — STRICT RULES (never violate these):\n' +
    '- The ONLY account changes agents are permitted to make are: updating email address or phone number.\n' +
    '- ALL other requests — including subscription cancellations, plan/tier changes, account status changes, product changes, account number changes, or any other modification — are NOT within agent scope.\n' +
    '- For any out-of-scope request: tell the customer that change is not something agents can process, and offer to escalate to a supervisor or team lead. Do NOT offer to help with it in any other way, and do NOT imply it will be done.\n' +
    '- Do NOT suggest, hint at, or offer any action that falls outside email/phone updates.\n\n' +
    'Rules for the suggested response:\n' +
    '- If the customer is not yet identified: ask for their account number or email address.\n' +
    '- If the goal requires a NEW value (e.g. new phone number, new email) and it has not been stated: ask for it specifically.\n' +
    '- If the goal requires verification info and it was not yet provided: ask for it.\n' +
    '- If all info is collected: confirm what will be done and tell the agent a confirmation button will appear.\n' +
    '- Acknowledge the previous message naturally before asking the next question.\n' +
    '- Keep the response to 1–2 sentences, warm and professional.\n' +
    '- Do NOT say "I have updated" — changes require agent confirmation first.\n\n' +
    'Return JSON only:\n' +
    '{\n' +
    '  "goal": "<customer goal phrase, or null if unclear>",\n' +
    '  "collectedInfo": ["<item1>", "<item2>"],\n' +
    '  "missingInfo": ["<item1>", "<item2>"],\n' +
    '  "suggestedResponse": "<what the agent says next>"\n' +
    '}';

  let parsed;
  try {
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 300,
      system: 'You are a customer service coaching AI. Respond only with valid JSON, no markdown.',
      messages: [{ role: 'user', content: prompt }],
    });
    parsed = parseJson(message.content[0].text);
  } catch (err) {
    console.warn('[agentLoop] parse error:', err.message);
    return;
  }

  if (!parsed.suggestedResponse) return;

  console.log(
    `[agentLoop] goal="${parsed.goal}" | missing=${JSON.stringify(parsed.missingInfo)}`
  );

  // Emit only suggestedResponse — the frontend merges it without clearing infoCards
  emitToCall(sessionId, 'ai:update', { suggestedResponse: parsed.suggestedResponse });
}
