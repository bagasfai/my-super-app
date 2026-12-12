-- +goose Up
-- Tabungan: a goal lives in one savings account. Allocations earmark part of that account's balance
-- for the goal (+ in, - out); an allocation made by moving money has the incoming transfer leg as
-- its transaction, so deleting the transfer removes the allocation too.
CREATE TABLE finance.goals (
  id            uuid PRIMARY KEY,
  user_id       uuid   NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name          text   NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  target_amount bigint NOT NULL CHECK (target_amount > 0),
  target_date   date,
  account_id    uuid   NOT NULL REFERENCES finance.accounts,
  per_period    bigint NOT NULL DEFAULT 0 CHECK (per_period >= 0), -- planned each payday period: A in Aman dipakai
  color         text,
  archived_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE finance.goal_allocations (
  id             uuid PRIMARY KEY,
  user_id        uuid   NOT NULL REFERENCES core.users ON DELETE CASCADE,
  goal_id        uuid   NOT NULL REFERENCES finance.goals ON DELETE CASCADE,
  alloc_date     date   NOT NULL,
  amount         bigint NOT NULL CHECK (amount <> 0),
  transaction_id uuid REFERENCES finance.transactions ON DELETE CASCADE,
  opening        bool   NOT NULL DEFAULT false, -- what was already saved when the goal was made: not this period's saving
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX goal_allocations_goal_idx ON finance.goal_allocations (goal_id, alloc_date);

-- Acara: a short dated budget (mudik, a 3-day trip). Expenses tagged with event_id belong to the
-- event and stay out of the period budget and the daily number.
CREATE TABLE finance.events (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  start_date date NOT NULL,
  end_date   date NOT NULL CHECK (end_date >= start_date),
  goal_id    uuid REFERENCES finance.goals ON DELETE SET NULL, -- paid from savings: not reserved from Aman dipakai
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE finance.event_lines (
  id          uuid PRIMARY KEY,
  event_id    uuid   NOT NULL REFERENCES finance.events ON DELETE CASCADE,
  name        text   NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  amount      bigint NOT NULL CHECK (amount >= 0),
  category_id uuid REFERENCES finance.categories,
  sort_order  int    NOT NULL DEFAULT 0
);

ALTER TABLE finance.transactions ADD COLUMN event_id uuid REFERENCES finance.events ON DELETE SET NULL;
CREATE INDEX transactions_event_idx ON finance.transactions (event_id) WHERE event_id IS NOT NULL;

-- +goose Down
ALTER TABLE finance.transactions DROP COLUMN event_id;
DROP TABLE finance.event_lines;
DROP TABLE finance.events;
DROP TABLE finance.goal_allocations;
DROP TABLE finance.goals;
