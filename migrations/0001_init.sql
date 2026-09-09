-- D1 schema for Spartan Developers form submissions.
-- Access control: the Worker is the only database client (no public DB keys).
-- See database/postgres-rls.sql for equivalent Postgres Row Level Security policies.

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT NOT NULL DEFAULT 'website',
  user_agent TEXT,
  ip_hash TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS newsletter_email_unique
  ON newsletter_subscribers (email);

CREATE TABLE IF NOT EXISTS join_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  major TEXT,
  interest TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS join_requests_email_idx
  ON join_requests (email);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS contact_messages_created_idx
  ON contact_messages (created_at);
