import OpenAI from 'openai';
import { config } from '../config/env.js';

const openai = new OpenAI({ apiKey: config.openaiApiKey });

const MODEL = 'text-embedding-3-small';
const DIMENSIONS = 1536;

export { DIMENSIONS };

/**
 * Embed a single string. Returns a Float32Array-compatible number[].
 */
export async function embed(text) {
  const resp = await openai.embeddings.create({
    model: MODEL,
    input: text.replace(/\n/g, ' '),
  });
  return resp.data[0].embedding;
}

/**
 * Batch-embed multiple strings (OpenAI supports up to 2048 per request).
 */
export async function embedBatch(texts) {
  const resp = await openai.embeddings.create({
    model: MODEL,
    input: texts.map((t) => t.replace(/\n/g, ' ')),
  });
  return resp.data.map((d) => d.embedding);
}
