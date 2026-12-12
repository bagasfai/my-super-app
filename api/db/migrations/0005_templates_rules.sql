-- +goose Up
-- Quick-entry templates ("Makan siang") and autofill rules ("note contains grab -> Transport").
-- A template window is stored as minutes after midnight in the user's time zone (0..1439); an end
-- before the start wraps past midnight (22:00-02:00).
CREATE TABLE finance.templates (
  id             uuid PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  kind           text NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense','income')),
  category_id    uuid NOT NULL REFERENCES finance.categories,
  account_id     uuid REFERENCES finance.accounts,        -- NULL: the account last used with this template
  default_amount bigint CHECK (default_amount > 0),       -- NULL: ask for the amount
  note           text,
  window_start   smallint CHECK (window_start BETWEEN 0 AND 1439),
  window_end     smallint CHECK (window_end BETWEEN 0 AND 1439),
  weekdays       smallint NOT NULL DEFAULT 127 CHECK (weekdays BETWEEN 1 AND 127), -- bit 0 = Senin .. bit 6 = Minggu
  active         bool NOT NULL DEFAULT true,
  sort_order     int  NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((window_start IS NULL) = (window_end IS NULL))
);
CREATE TABLE finance.template_tags (
  template_id uuid NOT NULL REFERENCES finance.templates ON DELETE CASCADE,
  tag_id      uuid NOT NULL REFERENCES core.tags ON DELETE CASCADE,
  PRIMARY KEY (template_id, tag_id)
);

-- Rules only fill the form; they never save anything on their own.
CREATE TABLE finance.rules (
  id         uuid PRIMARY KEY,
  user_id    uuid  NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name       text  NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  priority   int   NOT NULL DEFAULT 0,
  match      jsonb NOT NULL,
  fill       jsonb NOT NULL,
  active     bool  NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE finance.transactions ADD COLUMN template_id uuid REFERENCES finance.templates ON DELETE SET NULL;
CREATE INDEX transactions_template_idx ON finance.transactions (template_id, txn_date) WHERE template_id IS NOT NULL;

-- +goose Down
ALTER TABLE finance.transactions DROP COLUMN template_id;
DROP TABLE finance.rules;
DROP TABLE finance.template_tags;
DROP TABLE finance.templates;
