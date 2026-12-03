-- Ensure pgvector and uuid extensions are available from initial database bootstrap
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
