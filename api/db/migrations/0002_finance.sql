-- +goose Up
CREATE SCHEMA finance;

CREATE TABLE finance.accounts (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name          text NOT NULL,
  kind          text NOT NULL CHECK (kind IN
                ('cash','bank','ewallet','savings','investment','credit_card','paylater','loan')),
  is_liability  bool GENERATED ALWAYS AS (kind IN ('credit_card','paylater','loan')) STORED,
  is_spendable  bool NOT NULL DEFAULT true,
  credit_limit  bigint,
  statement_day smallint CHECK (statement_day BETWEEN 1 AND 31),
  due_day       smallint CHECK (due_day BETWEEN 1 AND 31),
  icon          text,
  color         text,
  sort_order    int NOT NULL DEFAULT 0,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE finance.categories (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  parent_id   uuid REFERENCES finance.categories,
  name        text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('expense','income')),
  system_key  text,
  icon        text,
  color       text,
  sort_order  int NOT NULL DEFAULT 0,
  archived_at timestamptz,
  UNIQUE NULLS NOT DISTINCT (user_id, parent_id, name),
  UNIQUE (user_id, system_key)
);

CREATE TABLE finance.merchants (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name                text NOT NULL,
  default_category_id uuid REFERENCES finance.categories,
  UNIQUE (user_id, name)
);

CREATE TABLE finance.transactions (
  id                uuid PRIMARY KEY,
  user_id           uuid   NOT NULL REFERENCES core.users ON DELETE CASCADE,
  account_id        uuid   NOT NULL REFERENCES finance.accounts,
  txn_date          date   NOT NULL,
  amount            bigint NOT NULL CHECK (amount <> 0),
  kind              text   NOT NULL CHECK (kind IN
                    ('expense','income','transfer','adjustment','opening')),
  category_id       uuid REFERENCES finance.categories,
  merchant_id       uuid REFERENCES finance.merchants,
  note              text,
  transfer_group_id uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON finance.transactions (user_id, txn_date DESC, id DESC);
CREATE INDEX ON finance.transactions (account_id, txn_date);
CREATE INDEX ON finance.transactions (transfer_group_id) WHERE transfer_group_id IS NOT NULL;

CREATE TABLE finance.transaction_tags (
  transaction_id uuid NOT NULL REFERENCES finance.transactions ON DELETE CASCADE,
  tag_id         uuid NOT NULL REFERENCES core.tags,
  PRIMARY KEY (transaction_id, tag_id)
);

CREATE TABLE finance.settings (
  user_id                uuid PRIMARY KEY REFERENCES core.users ON DELETE CASCADE,
  payday_day             smallint NOT NULL DEFAULT 28 CHECK (payday_day BETWEEN 1 AND 31),
  payday_shift           text NOT NULL DEFAULT 'next_workday'
                         CHECK (payday_shift IN ('next_workday','prev_workday','none')),
  holiday_country        text NOT NULL DEFAULT 'ID',
  count_collective_leave bool NOT NULL DEFAULT false
);

-- +goose Down
DROP SCHEMA finance CASCADE;
