/**
 * Action detector.
 *
 * Runs after EVERY final transcript segment.
 * Uses Claude Haiku to detect two types of intent in the most recent message:
 *
 *   "query"  — agent/customer wants to look up account data
 *              → executes the query immediately and emits action:query_result
 *
 *   "update" — customer wants to change account data
 *              → emits action:update_pending with current + proposed values
 *              → agent must click Confirm before the write happens
 *
 * Emitted Socket.io events:
 *   action:query_result   { queryType, title, data }
 *   action:update_pending { updateTarget, customerId, field, label,
 *                           currentValue, newValue, productId, productName }
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/env.js';
import { getCustomerById, lookupCustomerByPhone, searchCustomers } from '../customer/adapter.js';
import { updateSession } from '../sessions/store.js';
import { emitToCall } from '../websocket/server.js';

const client = new Anthropic({ apiKey: config.anthropicApiKey });

/** Strip markdown code fences that some models add despite being told not to. */
function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned);
}

/**
 * Returns true if any word from the customer-provided name matches any word in the
 * record name. Matching is fuzzy: exact OR sharing the same first 3 characters,
 * which handles common short-form name variations (Dave/David both start with "dav")
 * while still flagging clear mismatches (David vs Alice — "dav" ≠ "ali").
 */
function nameMatchesRecord(providedName, recordName) {
  const normalize = (s) => s.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  const provided = normalize(providedName).split(/\s+/).filter((w) => w.length > 1);
  const record = normalize(recordName).split(/\s+/);
  return provided.some((pWord) =>
    record.some((rWord) => {
      if (pWord === rWord) return true;
      if (pWord.length < 3 || rWord.length < 3) return false;
      return pWord.slice(0, 3) === rWord.slice(0, 3);
    })
  );
}

const FIELD_LABELS = {
  email: 'Email Address',
  phone: 'Phone Number',
  status: 'Account Status',
  plan_tier: 'Plan Tier',
  product_status: 'Product Status',
};

export async function maybeRunActionDetection(sessionId, session) {
  console.log("-------In maybeRunActionDetection");

  const finalSegments = session.transcript.filter((s) => s.final !== false);
  if (finalSegments.length === 0) return;

  // Only look at the last 10 utterances for context
  const recent = finalSegments.slice(-10);
  const transcriptText = recent.map((s) => `${s.speaker}: ${s.text}`).join('\n');

  // If no verified customer yet, try to identify/verify from the conversation.
  // A name-only match (lookupCandidate) still falls here — we keep trying for a
  // stronger identifier (email or phone) to verify before allowing any updates.
  if (!session.customerId) {
    await tryIdentifyCustomer(sessionId, transcriptText, session);
    return; // Wait for next message before attempting query/update detection
  }

  // Fetch fresh customer data so current values are accurate
  const customer = await getCustomerById(session.customerId);
  if (!customer) return;

  const productList = customer.products?.length
    ? customer.products.map((p) => `  - ${p.product_name} | tier: ${p.plan_tier} | status: ${p.status} | id: ${p.id}`).join('\n')
    : '  (none)';

  const customerContext = [
    `Name: ${customer.full_name}`,
    `Email: ${customer.email}`,
    `Phone: ${customer.phone}`,
    `Account status: ${customer.status}`,
    `Account number: ${customer.account_number}`,
    `Active products:\n${productList}`,
  ].join('\n');

  const prompt =
    `Current customer record:\n${customerContext}\n\n` +
    `Recent conversation (bottom = most recent):\n${transcriptText}\n\n` +
    'Analyze the LAST message only. Does it explicitly and unambiguously indicate:\n' +
    '1. A QUERY — wanting to see data (transactions, products, interactions, account info)\n' +
    '2. An UPDATE — wanting to change a field (email or phone only; subscription/product changes require escalation)\n\n' +
    'Rules:\n' +
    '- For updates, the new value must be explicitly stated.\n' +
    '- Only "email" and "phone" are valid update fields. Any other change (status, plan_tier, product_status, cancellation) is NOT permitted and must return action: null.\n' +
    '- Return action: null if intent is unclear or confidence < 0.85.\n\n' +
    'Respond with JSON only:\n' +
    '{\n' +
    '  "action": null | "query" | "update",\n' +
    '  "queryType": null | "transactions" | "products" | "interactions" | "customer_info",\n' +
    '  "updateTarget": null | "customer" | "product",\n' +
    '  "field": null | "email" | "phone",\n' +
    '  "newValue": null | "<exact new value>",\n' +
    '  "productId": null | "<id from active products list above>",\n' +
    '  "confidence": 0.0\n' +
    '}';

  let parsed;
  try {
    console.log("Sending to haiku");
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 256,
      system: 'You are a customer service AI. Respond only with valid JSON, no markdown, no explanation.',
      messages: [{ role: 'user', content: prompt }],
    });
    parsed = parseJson(message.content[0].text);
  } catch (err) {
    console.warn('[actionDetector] parse error:', err.message);
    return;
  }

  if (!parsed.action || parsed.confidence < 0.85) return;

  console.log(`[actionDetector] ${parsed.action} detected for session ${sessionId}:`, parsed.field || parsed.queryType);

  if (parsed.action === 'query') {
    await handleQuery(sessionId, customer, parsed);
  } else if (parsed.action === 'update') {
    await handleUpdate(sessionId, customer, parsed);
  }
}

// ─── Customer identification ─────────────────────────────────────────────────

/**
 * Scan the transcript for customer identifying information and update session state.
 *
 * Verification tiers:
 *   Strong  (account_number | email | phone) — sets session.customerId; allows queries + updates.
 *   Weak    (name only)                      — sets session.lookupCandidate; profile is shown
 *                                              but NO updates are allowed until phone/email match.
 *
 * @param {string} sessionId
 * @param {string} transcriptText  Last N utterances joined as "Speaker: text"
 * @param {object} session         Current session object from store
 */
async function tryIdentifyCustomer(sessionId, transcriptText, session) {
  // If we already have a name-only candidate, don't re-search by name — only
  // look for the stronger identifiers needed to verify that candidate.
  const hasCandidateOnly = session.lookupCandidate && !session.customerId;

  const isNameMismatch = hasCandidateOnly && session.nameMismatch;

  const prompt =
    'A customer is speaking with a support agent. Scan the conversation for any customer identifier.\n' +
    'Priority (highest → lowest):\n' +
    '  1. Account number (alphanumeric id like ACC-1004, 1004, AC-1004, etc.; the customer states as their account number)\n' +
    '  2. Email address\n' +
    '  3. Phone number (a number the customer says is their own number on file)\n' +
    (isNameMismatch
      ? `  (A name mismatch is active: customer said "${session.nameMismatchProvided}" but the record belongs to "${session.lookupCandidate.full_name}". ` +
        'Accept a strong identifier OR a name that matches the record name.)\n'
      : hasCandidateOnly
        ? '  (Name-only matches are EXCLUDED — a candidate is already on file; only return strong identifiers.)\n'
        : '  4. Full name (first AND last) — only if none of the above are present\n') +
    `\nConversation:\n${transcriptText}\n\n` +
    'Additionally, if the customer mentioned their own name anywhere in the conversation ' +
    '(e.g., "I\'m David", "This is Alice Smith", "My name is…"), capture it as customerNameMentioned. ' +
    'Set to null if the customer did not state a name.\n\n' +
    'Respond with JSON only:\n' +
    '{\n' +
    '  "found": true | false,\n' +
    '  "identifierType": "account_number" | "email" | "phone" | "name" | null,\n' +
    '  "identifierValue": "<exact value as stated>" | null,\n' +
    '  "customerNameMentioned": "<name the customer stated as their own>" | null\n' +
    '}';

  let parsed;
  try {
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 150,
      system: 'You are a customer identification AI. Respond only with valid JSON, no markdown.',
      messages: [{ role: 'user', content: prompt }],
    });
    parsed = parseJson(message.content[0].text);
  } catch (err) {
    console.warn('[actionDetector] identify parse error:', err.message);
    return;
  }

  if (!parsed.found || !parsed.identifierValue) return;

  console.log(`[actionDetector] attempting lookup by ${parsed.identifierType}: ${parsed.identifierValue}`);

  let basicCustomer = null;
  try {
    if (parsed.identifierType === 'phone') {
      basicCustomer = await lookupCustomerByPhone(parsed.identifierValue);
    } else if (parsed.identifierType === 'email') {
      const results = await searchCustomers({ email: parsed.identifierValue });
      basicCustomer = results[0] || null;
    } else if (parsed.identifierType === 'account_number') {
      const results = await searchCustomers({ accountNumber: parsed.identifierValue });
      basicCustomer = results[0] || null;
    } else if (parsed.identifierType === 'name') {
      // Name-only searching is no longer supported; skip and let it fall through to lookupFailed
      basicCustomer = null;
    }
  } catch (err) {
    console.error('[actionDetector] customer lookup error:', err.message);
    return;
  }

  // ── Name-only match (unverified) ─────────────────────────────────────────
  if (parsed.identifierType === 'name') {
    // During a name-mismatch re-check, accept the name if it matches the candidate.
    if (isNameMismatch) {
      if (parsed.identifierValue && nameMatchesRecord(parsed.identifierValue, session.lookupCandidate.full_name)) {
        const customer = session.lookupCandidate;
        console.log(`[actionDetector] name mismatch resolved — verified: ${customer.full_name}`);
        const resolvedVerifs = { ...(session.fieldVerifications || {}), name: 'verified' };
        await updateSession(sessionId, {
          customerId: customer.id,
          lookupCandidate: null,
          nameMismatch: false,
          nameMismatchProvided: null,
          lookupFailed: false,
          fieldVerifications: resolvedVerifs,
        });
        emitToCall(sessionId, 'customer:loaded', { customer });
        emitToCall(sessionId, 'verification:update', resolvedVerifs);
      }
      return;
    }

    if (!basicCustomer) {
      console.log('[actionDetector] no customer matched by name');
      return; // Don't set lookupFailed for name misses — ask for account/email/phone instead
    }
    let customer;
    try { customer = await getCustomerById(basicCustomer.id); } catch { customer = basicCustomer; }
    console.log(`[actionDetector] name-match candidate (unverified): ${customer.full_name}`);
    // Store as candidate only — customerId stays null until phone/email is verified
    await updateSession(sessionId, { lookupCandidate: customer });
    emitToCall(sessionId, 'customer:loaded', { customer });
    return;
  }

  // Helper: merge new field verification states and emit the event
  const fieldKey = parsed.identifierType === 'account_number' ? 'account_number' : parsed.identifierType;
  const existingVerifs = session.fieldVerifications || {};

  // ── Strong identifier — no match ──────────────────────────────────────────
  if (!basicCustomer) {
    console.log('[actionDetector] no customer matched');
    const updatedVerifs = { ...existingVerifs, [fieldKey]: 'failed' };
    await updateSession(sessionId, {
      lookupFailed: true,
      lookupIdentifier: parsed.identifierValue,
      lookupIdentifierType: parsed.identifierType,
      fieldVerifications: updatedVerifs,
    });
    emitToCall(sessionId, 'verification:update', updatedVerifs);
    return;
  }

  // ── Strong identifier — verified match ────────────────────────────────────
  let customer;
  try { customer = await getCustomerById(basicCustomer.id); } catch { customer = basicCustomer; }

  // Name mismatch check: if the customer stated their name and it doesn't
  // match the located record, hold verification until the agent resolves it.
  const mentionedName = parsed.customerNameMentioned;
  if (mentionedName && !nameMatchesRecord(mentionedName, customer.full_name)) {
    console.warn(`[actionDetector] name mismatch: customer said "${mentionedName}", record is "${customer.full_name}"`);
    const updatedVerifs = { ...existingVerifs, [fieldKey]: 'verified', name: 'failed' };
    await updateSession(sessionId, {
      lookupCandidate: customer,
      nameMismatch: true,
      nameMismatchProvided: mentionedName,
      lookupFailed: false,
      lookupIdentifier: null,
      lookupIdentifierType: null,
      fieldVerifications: updatedVerifs,
    });
    emitToCall(sessionId, 'customer:loaded', { customer });
    emitToCall(sessionId, 'verification:update', updatedVerifs);
    return;
  }

  console.log(`[actionDetector] verified customer: ${customer.full_name} (${customer.id})`);
  const nameVerif = mentionedName ? { name: 'verified' } : {};
  const updatedVerifs = { ...existingVerifs, [fieldKey]: 'verified', ...nameVerif };
  await updateSession(sessionId, {
    customerId: customer.id,
    lookupCandidate: null,  // candidate promoted to verified
    nameMismatch: false,
    nameMismatchProvided: null,
    lookupFailed: false,
    lookupIdentifier: null,
    lookupIdentifierType: null,
    fieldVerifications: updatedVerifs,
  });
  emitToCall(sessionId, 'customer:loaded', { customer });
  emitToCall(sessionId, 'verification:update', updatedVerifs);
}

// ─── Query handler ─────────────────────────────────────────────────────────

async function handleQuery(sessionId, customer, parsed) {
  let title;
  let data;

  switch (parsed.queryType) {
    case 'transactions':
      title = 'Recent Transactions';
      data = (customer.transactions || []).slice(0, 10);
      break;

    case 'products':
      title = 'Active Products & Plans';
      data = customer.products || [];
      break;

    case 'interactions':
      title = 'Recent Interactions';
      data = customer.recentInteractions || [];
      break;

    case 'customer_info':
    default:
      title = 'Account Information';
      data = {
        full_name: customer.full_name,
        email: customer.email,
        phone: customer.phone,
        status: customer.status,
        account_number: customer.account_number,
        member_since: customer.created_at?.slice(0, 10),
      };
      break;
  }

  emitToCall(sessionId, 'action:query_result', {
    queryType: parsed.queryType || 'customer_info',
    title,
    data,
  });
}

// ─── Update handler ─────────────────────────────────────────────────────────

async function handleUpdate(sessionId, customer, parsed) {
  let currentValue;
  let productName = null;

  if (parsed.updateTarget === 'product') {
    const product = customer.products?.find((p) => p.id === parsed.productId);
    if (!product) {
      // Fall back to first product if only one exists
      const fallback = customer.products?.[0];
      if (!fallback) return;
      parsed.productId = fallback.id;
      currentValue = parsed.field === 'plan_tier' ? fallback.plan_tier : fallback.status;
      productName = fallback.product_name;
    } else {
      currentValue = parsed.field === 'plan_tier' ? product.plan_tier : product.status;
      productName = product.product_name;
    }
  } else {
    currentValue = customer[parsed.field];
  }

  if (currentValue === undefined) return;

  emitToCall(sessionId, 'action:update_pending', {
    updateTarget: parsed.updateTarget || 'customer',
    customerId: customer.id,
    field: parsed.field,
    label: FIELD_LABELS[parsed.field] || parsed.field,
    currentValue,
    newValue: parsed.newValue,
    productId: parsed.productId,
    productName,
  });
}
