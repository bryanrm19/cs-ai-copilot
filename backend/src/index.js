import './config/env.js';
import http from 'http';
import express from 'express';
import { config } from './config/env.js';
import { redis } from './config/redis.js';
import { pool } from './config/db.js';
import { initSocketServer } from './websocket/server.js';
import { customersRouter } from './routes/customers.js';
import { knowledgeRouter } from './routes/knowledge.js';
import { sessionsRouter } from './routes/sessions.js';
import { seedDatabase } from './config/seed.js';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// CORS for dev
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  if (_req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Routes
app.use('/api/sessions', sessionsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/knowledge', knowledgeRouter);

app.get('/health', (_req, res) => res.json({ ok: true }));

// HTTP server (shared with Socket.io)
const server = http.createServer(app);

// Socket.io handles both agent UI events and binary audio streaming
initSocketServer(server);

async function start() {
  await redis.connect();
  await pool.connect(); // verify DB connection
  await seedDatabase();

  server.listen(config.port, () => {
    console.log(`[server] listening on port ${config.port}`);
  });
}

start().catch((err) => {
  console.error('[server] startup error', err);
  process.exit(1);
});
