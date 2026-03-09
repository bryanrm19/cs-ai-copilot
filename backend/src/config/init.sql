-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- ─── Customer tables ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS customers (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name      TEXT NOT NULL,
  email          TEXT UNIQUE,
  phone          TEXT,
  account_number TEXT UNIQUE,
  status         TEXT NOT NULL DEFAULT 'active',  -- active | suspended | closed
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes          TEXT
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_account ON customers(account_number);

CREATE TABLE IF NOT EXISTS transactions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,  -- purchase | refund | renewal | adjustment
  amount      NUMERIC(10,2) NOT NULL,
  currency    TEXT NOT NULL DEFAULT 'USD',
  description TEXT,
  status      TEXT NOT NULL DEFAULT 'completed',  -- pending | completed | failed | refunded
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS customer_products (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id  UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  plan_tier    TEXT,
  start_date   DATE,
  end_date     DATE,
  status       TEXT NOT NULL DEFAULT 'active'  -- active | cancelled | expired
);

CREATE INDEX IF NOT EXISTS idx_customer_products_customer ON customer_products(customer_id);

CREATE TABLE IF NOT EXISTS interaction_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  call_sid    TEXT,
  agent_id    UUID,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at    TIMESTAMPTZ,
  summary     TEXT,
  transcript  TEXT,
  topics      TEXT[]
);

CREATE INDEX IF NOT EXISTS idx_interactions_customer ON interaction_history(customer_id, started_at DESC);

-- ─── Knowledge base tables ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type    TEXT NOT NULL,
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  chunk_count  INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content     TEXT NOT NULL,
  page_number INT,
  embedding   vector(1536)
);

CREATE INDEX IF NOT EXISTS idx_chunks_document ON knowledge_chunks(document_id);
-- IVFFlat index for fast approximate nearest-neighbor search
-- (created after data is loaded, not here)
