/**
 * Text chunking utilities.
 *
 * Splits document text into overlapping chunks suitable for embedding.
 * Uses a simple word-count approach (avoids needing a tokenizer dependency).
 * 512 words ≈ 640 tokens on average, which fits well within embedding model limits.
 */

const CHUNK_WORDS = 400;
const OVERLAP_WORDS = 50;

/**
 * Split text into overlapping chunks.
 * @param {string} text
 * @returns {string[]}
 */
export function chunkText(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];

  let start = 0;
  while (start < words.length) {
    const end = Math.min(start + CHUNK_WORDS, words.length);
    chunks.push(words.slice(start, end).join(' '));
    if (end === words.length) break;
    start += CHUNK_WORDS - OVERLAP_WORDS;
  }

  return chunks.filter((c) => c.length > 20); // discard tiny trailing chunks
}
