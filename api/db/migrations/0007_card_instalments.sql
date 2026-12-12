-- +goose Up
-- A card purchase on a bank instalment plan (cicilan 0%) links to its plan through origin_txn_id.
-- The plan goes with the purchase.
ALTER TABLE finance.installments DROP CONSTRAINT installments_origin_txn_id_fkey,
  ADD CONSTRAINT installments_origin_txn_id_fkey FOREIGN KEY (origin_txn_id)
    REFERENCES finance.transactions ON DELETE CASCADE;
CREATE UNIQUE INDEX installments_origin_idx ON finance.installments (origin_txn_id) WHERE origin_txn_id IS NOT NULL;

-- txn_lines is what spending reads: every transaction once, except a purchase on an instalment
-- plan, which becomes one slice a month from its date (amount / count, the last slice takes the
-- rounding remainder). Balances keep reading finance.transactions: the card owes it all at once.
CREATE VIEW finance.txn_lines AS
SELECT t.id, t.user_id, t.account_id, t.txn_date, t.amount, t.kind, t.category_id, t.merchant_id, t.note,
       t.bill_id, t.event_id, 1::int AS slice_no, 1::int AS slice_of
FROM finance.transactions t
WHERE NOT EXISTS (SELECT 1 FROM finance.installments i WHERE i.origin_txn_id = t.id)
UNION ALL
SELECT t.id, t.user_id, t.account_id, (t.txn_date + make_interval(months => g.k))::date,
       CASE WHEN g.k = i.total_count - 1 THEN t.amount - (t.amount / i.total_count) * (i.total_count - 1)
            ELSE t.amount / i.total_count END,
       t.kind, t.category_id, t.merchant_id, t.note, t.bill_id, t.event_id, g.k + 1, i.total_count::int
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
CROSS JOIN LATERAL generate_series(0, i.total_count - 1) AS g(k);

-- +goose Down
DROP VIEW finance.txn_lines;
DROP INDEX finance.installments_origin_idx;
ALTER TABLE finance.installments DROP CONSTRAINT installments_origin_txn_id_fkey,
  ADD CONSTRAINT installments_origin_txn_id_fkey FOREIGN KEY (origin_txn_id)
    REFERENCES finance.transactions ON DELETE SET NULL;
