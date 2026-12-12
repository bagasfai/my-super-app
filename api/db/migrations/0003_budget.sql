-- +goose Up
CREATE TABLE finance.budget_plans (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  source      text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','engine')),
  archived_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE finance.budget_lines (
  id                uuid PRIMARY KEY,
  plan_id           uuid   NOT NULL REFERENCES finance.budget_plans ON DELETE CASCADE,
  name              text   NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  amount            bigint NOT NULL CHECK (amount >= 0),
  reserve_remaining bool   NOT NULL DEFAULT false,
  rollover          bool   NOT NULL DEFAULT false,
  sort_order        int    NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX budget_lines_plan_idx ON finance.budget_lines (plan_id, sort_order);

CREATE TABLE finance.budget_line_categories (
  line_id     uuid NOT NULL REFERENCES finance.budget_lines ON DELETE CASCADE,
  plan_id     uuid NOT NULL REFERENCES finance.budget_plans ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES finance.categories,
  PRIMARY KEY (line_id, category_id),
  UNIQUE (plan_id, category_id)
);

CREATE TABLE finance.budget_line_tags (
  line_id uuid NOT NULL REFERENCES finance.budget_lines ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES finance.budget_plans ON DELETE CASCADE,
  tag_id  uuid NOT NULL REFERENCES core.tags,
  PRIMARY KEY (line_id, tag_id),
  UNIQUE (plan_id, tag_id)
);

ALTER TABLE finance.settings
  ADD COLUMN default_plan_id uuid REFERENCES finance.budget_plans ON DELETE SET NULL;

-- A period row exists only once something needs to be stored about it: the day the salary
-- really arrived, or which plan it uses. Periods without a row follow the payday rule.
CREATE TABLE finance.periods (
  id             uuid PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  expected_start date NOT NULL,
  start_date     date NOT NULL,
  salary_txn_id  uuid REFERENCES finance.transactions ON DELETE SET NULL,
  plan_id        uuid REFERENCES finance.budget_plans ON DELETE SET NULL,
  UNIQUE (user_id, expected_start),
  UNIQUE (user_id, start_date)
);

-- +goose Down
DROP TABLE finance.periods;
ALTER TABLE finance.settings DROP COLUMN default_plan_id;
DROP TABLE finance.budget_line_tags;
DROP TABLE finance.budget_line_categories;
DROP TABLE finance.budget_lines;
DROP TABLE finance.budget_plans;
