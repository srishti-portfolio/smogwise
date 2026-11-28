-- Smogwise schema (PostgreSQL 15+ / Neon). Idempotent: safe to run on every deploy.

CREATE TABLE IF NOT EXISTS users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username       text NOT NULL CHECK (char_length(username) BETWEEN 3 AND 30),
  email          text NOT NULL CHECK (email = lower(email)),
  password_hash  text NOT NULL,
  avatar         text,
  lifestyle      jsonb NOT NULL DEFAULT '{}'::jsonb,
  token_version  integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (lower(username));

CREATE TABLE IF NOT EXISTS chats (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chats_user_recent_idx ON chats (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chat_id     uuid NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('user', 'model')),
  content     text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_chat_idx ON messages (chat_id, id);

CREATE TABLE IF NOT EXISTS contributions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day         date NOT NULL,
  label       text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 120),
  source      text NOT NULL CHECK (source IN ('ai', 'custom')),
  impact      text CHECK (impact IS NULL OR char_length(impact) <= 300),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contributions_unique_label UNIQUE (user_id, day, label)
);

CREATE INDEX IF NOT EXISTS contributions_user_day_idx ON contributions (user_id, day);
