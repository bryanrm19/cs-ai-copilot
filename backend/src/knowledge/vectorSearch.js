import { embed } from './embeddings.js';
import { query } from '../config/db.js';

/**
 * Semantic search against the knowledge base.
 * Returns the top-K most relevant chunks with their source document name.
 *
 * @param {string} queryText
 * @param {number} limit
 * @returns {Promise<Array<{ chunkId, documentName, content, similarity }>>}
 */
export async function searchKnowledge(queryText, limit = 6) {
  const embedding = await embed(queryText);

  // pgvector cosine distance operator <=>
  const result = await query(
    `SELECT
       kc.id          AS "chunkId",
       kd.name        AS "documentName",
       kc.content,
       1 - (kc.embedding <=> $1::vector) AS similarity
     FROM knowledge_chunks kc
     JOIN knowledge_documents kd ON kd.id = kc.document_id
     ORDER BY kc.embedding <=> $1::vector
     LIMIT $2`,
    [`[${embedding.join(',')}]`, limit]
  );

  return result.rows;
}
