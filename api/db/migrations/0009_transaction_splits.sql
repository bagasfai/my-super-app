-- +goose Up
-- One receipt across several categories (supermarket: groceries + household). The transaction keeps
-- its full amount and the first part's category, so lists and balances read it as one row; spending
-- reads the parts through txn_lines. A split purchase cannot also be a card instalment.
CREATE TABLE finance.transaction_splits (
  id             uuid PRIMARY KEY,
  transaction_id uuid   NOT NULL REFERENCES finance.transactions ON DELETE CASCADE,
  category_id    uuid   NOT NULL REFERENCES finance.categories,
  amount         bigint NOT NULL CHECK (amount <> 0),
  note           text,
  sort_order     int    NOT NULL DEFAULT 0
);
CREATE INDEX transaction_splits_txn_idx ON finance.transaction_splits (transaction_id, sort_order);
CREATE INDEX transaction_splits_cat_idx ON finance.transaction_splits (category_id);

DROP VIEW finance.txn_lines;
CREATE VIEW finance.txn_lines AS
SELECT t.id, t.user_id, t.account_id, t.txn_date, t.amount, t.kind, t.category_id, t.merchant_id, t.note,
       t.bill_id, t.event_id, 1::int AS slice_no, 1::int AS slice_of, 'purchase'::text AS line
FROM finance.transactions t
WHERE NOT EXISTS (SELECT 1 FROM finance.installments i WHERE i.origin_txn_id = t.id)
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_splits s WHERE s.transaction_id = t.id)
UNION ALL
SELECT t.id, t.user_id, t.account_id, t.txn_date, s.amount, t.kind, s.category_id, t.merchant_id,
       COALESCE(s.note, t.note), t.bill_id, t.event_id, s.sort_order + 1, 1, 'split'
FROM finance.transactions t
JOIN finance.transaction_splits s ON s.transaction_id = t.id
UNION ALL
SELECT t.id, t.user_id, t.account_id, (t.txn_date + make_interval(months => g.k))::date,
       CASE WHEN g.k = i.total_count - 1 THEN t.amount - (t.amount / i.total_count) * (i.total_count - 1)
            ELSE t.amount / i.total_count END,
       t.kind, t.category_id, t.merchant_id, t.note, t.bill_id, t.event_id, g.k + 1, i.total_count::int, 'purchase'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
CROSS JOIN LATERAL generate_series(0, i.total_count - 1) AS g(k)
UNION ALL
SELECT t.id, t.user_id, t.account_id, (t.txn_date + make_interval(months => g.k))::date,
       -(i.installment_amount + t.amount / i.total_count),
       t.kind, c.id, t.merchant_id, t.note, NULL::uuid, t.event_id, g.k + 1, i.total_count::int, 'interest'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
LEFT JOIN finance.categories c ON c.user_id = t.user_id AND c.system_key = 'interest'
CROSS JOIN LATERAL generate_series(0, i.total_count - 1) AS g(k)
WHERE i.installment_amount + t.amount / i.total_count > 0
UNION ALL
SELECT t.id, t.user_id, t.account_id, t.txn_date, -i.fee_amount,
       t.kind, c.id, t.merchant_id, t.note, NULL::uuid, t.event_id, 1, 1, 'fee'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
LEFT JOIN finance.categories c ON c.user_id = t.user_id AND c.system_key = 'admin_fee'
WHERE i.fee_amount > 0;

-- +goose Down
DROP VIEW finance.txn_lines;
CREATE VIEW finance.txn_lines AS
SELECT t.id, t.user_id, t.account_id, t.txn_date, t.amount, t.kind, t.category_id, t.merchant_id, t.note,
       t.bill_id, t.event_id, 1::int AS slice_no, 1::int AS slice_of, 'purchase'::text AS line
FROM finance.transactions t
WHERE NOT EXISTS (SELECT 1 FROM finance.installments i WHERE i.origin_txn_id = t.id)
UNION ALL
SELECT t.id, t.user_id, t.account_id, (t.txn_date + make_interval(months => g.k))::date,
       CASE WHEN g.k = i.total_count - 1 THEN t.amount - (t.amount / i.total_count) * (i.total_count - 1)
            ELSE t.amount / i.total_count END,
       t.kind, t.category_id, t.merchant_id, t.note, t.bill_id, t.event_id, g.k + 1, i.total_count::int, 'purchase'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
CROSS JOIN LATERAL generate_series(0, i.total_count - 1) AS g(k)
UNION ALL
SELECT t.id, t.user_id, t.account_id, (t.txn_date + make_interval(months => g.k))::date,
       -(i.installment_amount + t.amount / i.total_count),
       t.kind, c.id, t.merchant_id, t.note, NULL::uuid, t.event_id, g.k + 1, i.total_count::int, 'interest'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
LEFT JOIN finance.categories c ON c.user_id = t.user_id AND c.system_key = 'interest'
CROSS JOIN LATERAL generate_series(0, i.total_count - 1) AS g(k)
WHERE i.installment_amount + t.amount / i.total_count > 0
UNION ALL
SELECT t.id, t.user_id, t.account_id, t.txn_date, -i.fee_amount,
       t.kind, c.id, t.merchant_id, t.note, NULL::uuid, t.event_id, 1, 1, 'fee'
FROM finance.transactions t
JOIN finance.installments i ON i.origin_txn_id = t.id
LEFT JOIN finance.categories c ON c.user_id = t.user_id AND c.system_key = 'admin_fee'
WHERE i.fee_amount > 0;
DROP TABLE finance.transaction_splits;
