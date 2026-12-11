-- +goose Up
CREATE EXTENSION IF NOT EXISTS citext;
CREATE SCHEMA core;

CREATE TABLE core.users (
  id            uuid PRIMARY KEY,
  email         citext NOT NULL UNIQUE,
  password_hash text   NOT NULL,
  display_name  text   NOT NULL,
  timezone      text   NOT NULL DEFAULT 'Asia/Jakarta',
  prefs         jsonb  NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE core.sessions (
  id           uuid PRIMARY KEY,
  user_id      uuid  NOT NULL REFERENCES core.users ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  user_agent   text,
  expires_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON core.sessions (user_id);

CREATE TABLE core.tags (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name        text NOT NULL,
  color       text,
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE core.public_holidays (
  country             text NOT NULL DEFAULT 'ID',
  date                date NOT NULL,
  name                text NOT NULL,
  is_collective_leave bool NOT NULL DEFAULT false,
  PRIMARY KEY (country, date)
);

CREATE TABLE core.idempotency_keys (
  user_id     uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  key         text NOT NULL,
  status_code int  NOT NULL,
  response    jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- +goose Down
DROP SCHEMA core CASCADE;
