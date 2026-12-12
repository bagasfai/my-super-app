-- +goose Up
-- Loans, paylater and card instalments. How many are paid and what is left are derived from
-- paid_count_at_start plus the bill_payments of the matching bill.
CREATE TABLE finance.installments (
  id                  uuid PRIMARY KEY,
  user_id             uuid     NOT NULL REFERENCES core.users ON DELETE CASCADE,
  account_id          uuid     NOT NULL REFERENCES finance.accounts,
  title               text     NOT NULL CHECK (length(title) BETWEEN 1 AND 40),
  principal           bigint   NOT NULL CHECK (principal > 0),
  installment_amount  bigint   NOT NULL CHECK (installment_amount > 0),
  total_count         smallint NOT NULL CHECK (total_count BETWEEN 1 AND 360),
  paid_count_at_start smallint NOT NULL DEFAULT 0 CHECK (paid_count_at_start >= 0),
  first_due_date      date     NOT NULL,
  fee_amount          bigint   NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  origin_txn_id       uuid REFERENCES finance.transactions ON DELETE SET NULL,
  closed_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (paid_count_at_start <= total_count)
);

-- A bill stores its rule (every month on the 5th, Rp150.000), never a schedule of future rows.
CREATE TABLE finance.bills (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name                text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  kind                text NOT NULL CHECK (kind IN ('fixed','installment','card_statement')),
  amount              bigint CHECK (amount > 0),
  frequency           text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly','yearly')),
  due_day             smallint NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  due_month           smallint CHECK (due_month BETWEEN 1 AND 12),
  pay_from_account_id uuid REFERENCES finance.accounts,
  category_id         uuid REFERENCES finance.categories,
  card_account_id     uuid REFERENCES finance.accounts,
  installment_id      uuid REFERENCES finance.installments ON DELETE CASCADE,
  starts_on           date NOT NULL,
  ends_on             date,
  remind_days_before  smallint NOT NULL DEFAULT 1,
  archived_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'card_statement' OR amount IS NOT NULL),
  CHECK (kind <> 'card_statement' OR card_account_id IS NOT NULL),
  CHECK (kind <> 'installment' OR installment_id IS NOT NULL),
  CHECK (frequency = 'monthly' OR due_month IS NOT NULL),
  CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX bills_user_idx ON finance.bills (user_id) WHERE archived_at IS NULL;

CREATE TABLE finance.bill_payments (
  bill_id        uuid NOT NULL REFERENCES finance.bills ON DELETE CASCADE,
  due_date       date NOT NULL,
  transaction_id uuid REFERENCES finance.transactions ON DELETE SET NULL,
  amount         bigint NOT NULL DEFAULT 0,
  status         text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','skipped')),
  paid_on        date NOT NULL,
  PRIMARY KEY (bill_id, due_date)
);

ALTER TABLE finance.transactions ADD COLUMN bill_id uuid REFERENCES finance.bills ON DELETE SET NULL;
CREATE INDEX transactions_bill_idx ON finance.transactions (bill_id) WHERE bill_id IS NOT NULL;

-- +goose Down
ALTER TABLE finance.transactions DROP COLUMN bill_id;
DROP TABLE finance.bill_payments;
DROP TABLE finance.bills;
DROP TABLE finance.installments;
