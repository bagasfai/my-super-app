-- +goose Up
-- A split card purchase may carry interest and a one-time admin fee. The plan's installment_amount
-- is what the bank bills each month; above the principal slice it is interest. txn_lines adds the
-- interest of each month and the fee (on the purchase date) as their own expense lines, under the
-- user's Bunga and Biaya admin categories, so they never inflate the purchase's own category.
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

-- +goose Down
DROP VIEW finance.txn_lines;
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
