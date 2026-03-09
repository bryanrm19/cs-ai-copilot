import pg from 'pg';
import { config } from './env.js';

const { Pool } = pg;

export const pool = new Pool({ connectionString: config.databaseUrl });

pool.on('error', (err) => {
  console.error('[db] unexpected pool error', err);
});

export async function query(text, params) {
  const result = await pool.query(text, params);
  return result;
}
