-- Equivalent Postgres + Row Level Security policies for Supabase/Neon/etc.
-- D1 does not expose a client-side API, so the Worker enforces the same rules
-- in application code. Apply this file if you migrate to Postgres.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source TEXT NOT NULL DEFAULT 'website',
  user_agent TEXT,
  ip_hash TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS newsletter_email_unique
  ON newsletter_subscribers (lower(email));

CREATE TABLE IF NOT EXISTS join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  major TEXT,
  interest TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_hash TEXT
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_hash TEXT
);

ALTER TABLE newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

-- The anon and authenticated roles exist on Supabase. Elsewhere, create them first.
GRANT INSERT ON newsletter_subscribers, join_requests, contact_messages TO anon, authenticated;

-- Anonymous website visitors may INSERT only (subscribe / join / contact).
CREATE POLICY newsletter_anon_insert
  ON newsletter_subscribers
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    AND char_length(email) <= 254
    AND source = 'website'
  );

CREATE POLICY join_anon_insert
  ON join_requests
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(name)) BETWEEN 1 AND 120
    AND email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    AND char_length(email) <= 254
    AND char_length(coalesce(major, '')) <= 120
    AND char_length(coalesce(interest, '')) <= 500
  );

CREATE POLICY contact_anon_insert
  ON contact_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(name)) BETWEEN 1 AND 120
    AND email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    AND char_length(email) <= 254
    AND char_length(trim(message)) BETWEEN 1 AND 2000
  );

-- No SELECT/UPDATE/DELETE for anon — officers use service role or authenticated admin.
-- Explicit deny-by-absence: RLS with no SELECT policy blocks reads for anon.
