-- Runs once, when the Postgres volume is first created.
-- Extensions used by NextZen Bazar:
--   vector   : AI embeddings (smart search, chatbot knowledge base)
--   pg_trgm  : fuzzy text search (typo-tolerant product search)
--   citext   : case-insensitive emails
--   pgcrypto : gen_random_uuid() and crypto helpers
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Separate database for automated tests, so tests never touch dev data.
CREATE DATABASE nextzen_test;
\connect nextzen_test
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
