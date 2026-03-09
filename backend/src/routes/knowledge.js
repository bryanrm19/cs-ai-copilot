/**
 * Knowledge base REST API.
 *
 * POST /api/knowledge/upload   — upload and index a document
 * GET  /api/knowledge          — list all documents
 * DELETE /api/knowledge/:id    — delete a document and its chunks
 */

import { Router } from 'express';
import multer from 'multer';
import { query } from '../config/db.js';
import { extractText } from '../knowledge/parser.js';
import { chunkText } from '../knowledge/chunker.js';
import { embedBatch } from '../knowledge/embeddings.js';

export const knowledgeRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/markdown',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

knowledgeRouter.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No valid file provided' });

  const { originalname, mimetype, buffer } = req.file;
  const name = req.body.name || originalname;

  try {
    // 1. Extract text
    const text = await extractText(buffer, mimetype);

    // 2. Chunk
    const chunks = chunkText(text);
    if (chunks.length === 0) {
      return res.status(400).json({ error: 'Document appears to be empty' });
    }

    // 3. Embed all chunks (batch)
    const embeddings = await embedBatch(chunks);

    // 4. Persist document record
    const docResult = await query(
      'INSERT INTO knowledge_documents (name, original_filename, mime_type, chunk_count) VALUES ($1, $2, $3, $4) RETURNING id',
      [name, originalname, mimetype, chunks.length]
    );
    const documentId = docResult.rows[0].id;

    // 5. Persist chunks with embeddings
    for (let i = 0; i < chunks.length; i++) {
      await query(
        'INSERT INTO knowledge_chunks (document_id, chunk_index, content, embedding) VALUES ($1, $2, $3, $4::vector)',
        [documentId, i, chunks[i], `[${embeddings[i].join(',')}]`]
      );
    }

    res.json({ id: documentId, name, chunkCount: chunks.length });
  } catch (err) {
    console.error('[knowledge] upload error', err);
    res.status(500).json({ error: err.message });
  }
});

knowledgeRouter.get('/', async (_req, res) => {
  const result = await query(
    'SELECT id, name, original_filename, mime_type, chunk_count, uploaded_at FROM knowledge_documents ORDER BY uploaded_at DESC'
  );
  res.json(result.rows);
});

knowledgeRouter.delete('/:id', async (req, res) => {
  // Chunks deleted via CASCADE
  await query('DELETE FROM knowledge_documents WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});
