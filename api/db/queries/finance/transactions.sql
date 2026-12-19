-- name: CreateTransaction :one
INSERT INTO finance.transactions (id, user_id, account_id, txn_date, amount, kind, category_id, merchant_id, note, transfer_group_id, bill_id, template_id, event_id)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
RETURNING *;

-- name: AddTransactionTag :exec
INSERT INTO finance.transaction_tags (transaction_id, tag_id) VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: ClearTransactionTags :exec
DELETE FROM finance.transaction_tags WHERE transaction_id = $1;

-- name: GetTransaction :one
SELECT * FROM finance.transactions WHERE id = $1 AND user_id = $2;

-- name: ListTransactionsByGroup :many
SELECT * FROM finance.transactions
WHERE user_id = $1 AND transfer_group_id = $2
ORDER BY amount;

-- name: ListTransactions :many
-- Satu baris per kejadian. Transfer punya dua kaki (− dan +); kalau collapse_transfers,
-- kaki minus disembunyikan dan kaki plus bawa nama akun asal.
SELECT t.id, t.account_id, t.txn_date, t.amount, t.kind, t.category_id, t.merchant_id,
       t.note, t.transfer_group_id, t.created_at, t.event_id,
       a.name AS account_name,
       ev.name AS event_name,
       c.name AS category_name,
       c.color AS category_color,
       pc.name AS category_parent_name,
       sa.id AS from_account_id,
       sa.name AS from_account_name,
       COALESCE(ci.total_count, 0)::int AS installment_count,
       COALESCE(ci.installment_amount, 0)::bigint AS installment_monthly,
       COALESCE(ci.fee_amount, 0)::bigint AS installment_fee,
       COALESCE((SELECT json_agg(json_build_object('category_id', sp.category_id, 'category_name', spc.name,
                                                   'category_color', spc.color, 'amount', sp.amount, 'note', sp.note)
                                 ORDER BY sp.sort_order)
                 FROM finance.transaction_splits sp JOIN finance.categories spc ON spc.id = sp.category_id
                 WHERE sp.transaction_id = t.id), '[]')::json AS splits,
       COALESCE((SELECT array_agg(g.name ORDER BY g.name)::text[]
                 FROM finance.transaction_tags tt JOIN core.tags g ON g.id = tt.tag_id
                 WHERE tt.transaction_id = t.id), '{}')::text[] AS tags
FROM finance.transactions t
JOIN finance.accounts a ON a.id = t.account_id
LEFT JOIN finance.categories c ON c.id = t.category_id
LEFT JOIN finance.categories pc ON pc.id = c.parent_id
LEFT JOIN finance.events ev ON ev.id = t.event_id
LEFT JOIN finance.installments ci ON ci.origin_txn_id = t.id
LEFT JOIN LATERAL (
  SELECT s.account_id FROM finance.transactions s
  WHERE t.kind = 'transfer' AND t.amount > 0
    AND s.transfer_group_id = t.transfer_group_id AND s.kind = 'transfer' AND s.amount < 0
  LIMIT 1
) src ON true
LEFT JOIN finance.accounts sa ON sa.id = src.account_id
WHERE t.user_id = sqlc.arg(user_id)
  AND (sqlc.narg(id)::uuid IS NULL OR t.id = sqlc.narg(id))
  AND (sqlc.narg(from_date)::date IS NULL OR t.txn_date >= sqlc.narg(from_date))
  AND (sqlc.narg(to_date)::date IS NULL OR t.txn_date <= sqlc.narg(to_date))
  AND (sqlc.narg(account_id)::uuid IS NULL OR t.account_id = sqlc.narg(account_id))
  AND (sqlc.narg(event_id)::uuid IS NULL OR t.event_id = sqlc.narg(event_id))
  AND (sqlc.narg(category_id)::uuid IS NULL OR t.category_id = sqlc.narg(category_id) OR c.parent_id = sqlc.narg(category_id)
       OR EXISTS (SELECT 1 FROM finance.transaction_splits fs JOIN finance.categories fc ON fc.id = fs.category_id
                  WHERE fs.transaction_id = t.id AND (fs.category_id = sqlc.narg(category_id) OR fc.parent_id = sqlc.narg(category_id))))
  AND (sqlc.narg(q)::text IS NULL OR t.note ILIKE '%' || sqlc.narg(q) || '%' OR c.name ILIKE '%' || sqlc.narg(q) || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q) || '%' OR a.name ILIKE '%' || sqlc.narg(q) || '%'
       OR abs(t.amount) = sqlc.narg(q_amount)::bigint
       OR EXISTS (SELECT 1 FROM finance.transaction_tags qt JOIN core.tags qg ON qg.id = qt.tag_id
                  WHERE qt.transaction_id = t.id AND qg.name ILIKE '%' || sqlc.narg(q) || '%'))
  AND (sqlc.narg(kind)::text IS NULL OR t.kind = sqlc.narg(kind))
  -- tag_ids: punya salah satu tag ini. exclude_tag_ids: tidak punya satu pun.
  AND (COALESCE(cardinality(sqlc.arg(tag_ids)::uuid[]), 0) = 0 OR EXISTS (
         SELECT 1 FROM finance.transaction_tags it WHERE it.transaction_id = t.id AND it.tag_id = ANY(sqlc.arg(tag_ids)::uuid[])))
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags xt
                  WHERE xt.transaction_id = t.id AND xt.tag_id = ANY(sqlc.arg(exclude_tag_ids)::uuid[]))
  AND NOT (sqlc.arg(collapse_transfers)::bool AND t.kind = 'transfer' AND t.amount < 0)
  AND (sqlc.narg(cursor_date)::date IS NULL
       OR (t.txn_date, t.id) < (sqlc.narg(cursor_date)::date, sqlc.narg(cursor_id)::uuid))
ORDER BY t.txn_date DESC, t.id DESC
LIMIT sqlc.arg(row_limit);

-- name: UpdateTransaction :one
UPDATE finance.transactions
SET account_id  = $3,
    txn_date    = $4,
    amount      = $5,
    category_id = $6,
    merchant_id = $7,
    note        = $8,
    event_id    = $9,
    updated_at  = now()
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteTransaction :exec
DELETE FROM finance.transactions WHERE id = $1 AND user_id = $2;

-- name: DeleteTransactionGroup :exec
DELETE FROM finance.transactions WHERE user_id = $1 AND transfer_group_id = $2;

-- name: PeriodTotals :one
SELECT
  COALESCE(SUM(amount) FILTER (WHERE kind = 'income'), 0)::bigint AS income,
  COALESCE(-SUM(amount) FILTER (WHERE kind = 'expense'), 0)::bigint AS expense
FROM finance.txn_lines
WHERE user_id = $1 AND txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date);

-- name: ExpensesOnDate :many
-- Spending that counts against today: from money you can spend (or a card), not from savings.
-- A split card purchase shows once, as today's slice with its interest and fee.
SELECT t.id, SUM(t.amount)::bigint AS amount, t.note, oc.name AS category_name, oc.color AS category_color
FROM finance.txn_lines t
JOIN finance.accounts a ON a.id = t.account_id
JOIN finance.transactions o ON o.id = t.id
LEFT JOIN finance.categories oc ON oc.id = o.category_id
WHERE t.user_id = $1 AND t.txn_date = $2 AND t.kind = 'expense' AND t.bill_id IS NULL AND t.event_id IS NULL
  AND (a.is_spendable OR a.is_liability)
GROUP BY t.id, t.note, oc.name, oc.color
ORDER BY t.id;

-- name: EarliestTxnDate :one
SELECT txn_date FROM finance.transactions WHERE user_id = $1 ORDER BY txn_date LIMIT 1;

-- name: SpendableBalanceBefore :one
-- Saldo awal hari: akun yang bisa dipakai belanja dan bukan utang, sebelum tanggal $2.
-- Saldo awal dan penyesuaian saldo yang dicatat hari ini juga dihitung: penyesuaian menyetel saldo
-- sekarang, jadi pengeluaran hari ini (yang dihitung terpisah) sudah tertanggung di dalamnya.
SELECT COALESCE(SUM(t.amount), 0)::bigint
FROM finance.transactions t
JOIN finance.accounts a ON a.id = t.account_id
WHERE t.user_id = $1
  AND (t.txn_date < $2 OR (t.kind IN ('opening', 'adjustment') AND t.txn_date = $2))
  AND a.is_spendable AND NOT a.is_liability AND a.archived_at IS NULL;

-- name: LastExpenseAccount :one
SELECT t.account_id FROM finance.transactions t
JOIN finance.accounts a ON a.id = t.account_id
WHERE t.user_id = $1 AND t.kind = 'expense' AND a.archived_at IS NULL
ORDER BY t.created_at DESC
LIMIT 1;

-- name: CreateSplit :exec
INSERT INTO finance.transaction_splits (id, transaction_id, category_id, amount, note, sort_order)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: DeleteSplitsForTxn :exec
DELETE FROM finance.transaction_splits WHERE transaction_id = $1;

-- name: CountSplits :one
SELECT COUNT(*)::int FROM finance.transaction_splits WHERE transaction_id = $1;

-- name: SumTransactions :one
-- Total masuk/keluar untuk filter yang sama dengan ListTransactions (tanpa halaman). Hanya
-- pemasukan dan pengeluaran yang dihitung: transfer, saldo awal, dan penyesuaian tidak. Kalau filter kategori kena struk split, yang dihitung
-- hanya bagian split yang cocok.
SELECT COUNT(*)::int AS count,
       COALESCE(SUM(x.amt) FILTER (WHERE x.kind IN ('expense', 'income') AND x.amt > 0), 0)::bigint AS money_in,
       COALESCE(-SUM(x.amt) FILTER (WHERE x.kind IN ('expense', 'income') AND x.amt < 0), 0)::bigint AS money_out
FROM (
SELECT t.kind,
       CASE WHEN sqlc.narg(category_id)::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM finance.transaction_splits ss WHERE ss.transaction_id = t.id)
            THEN (SELECT COALESCE(SUM(fs.amount), 0) FROM finance.transaction_splits fs JOIN finance.categories fc ON fc.id = fs.category_id
                  WHERE fs.transaction_id = t.id AND (fs.category_id = sqlc.narg(category_id) OR fc.parent_id = sqlc.narg(category_id)))
            ELSE t.amount END AS amt
FROM finance.transactions t
JOIN finance.accounts a ON a.id = t.account_id
LEFT JOIN finance.categories c ON c.id = t.category_id
LEFT JOIN finance.categories pc ON pc.id = c.parent_id
WHERE t.user_id = sqlc.arg(user_id)
  AND (sqlc.narg(from_date)::date IS NULL OR t.txn_date >= sqlc.narg(from_date))
  AND (sqlc.narg(to_date)::date IS NULL OR t.txn_date <= sqlc.narg(to_date))
  AND (sqlc.narg(account_id)::uuid IS NULL OR t.account_id = sqlc.narg(account_id))
  AND (sqlc.narg(event_id)::uuid IS NULL OR t.event_id = sqlc.narg(event_id))
  AND (sqlc.narg(category_id)::uuid IS NULL OR t.category_id = sqlc.narg(category_id) OR c.parent_id = sqlc.narg(category_id)
       OR EXISTS (SELECT 1 FROM finance.transaction_splits fs JOIN finance.categories fc ON fc.id = fs.category_id
                  WHERE fs.transaction_id = t.id AND (fs.category_id = sqlc.narg(category_id) OR fc.parent_id = sqlc.narg(category_id))))
  AND (sqlc.narg(q)::text IS NULL OR t.note ILIKE '%' || sqlc.narg(q) || '%' OR c.name ILIKE '%' || sqlc.narg(q) || '%'
       OR pc.name ILIKE '%' || sqlc.narg(q) || '%' OR a.name ILIKE '%' || sqlc.narg(q) || '%'
       OR abs(t.amount) = sqlc.narg(q_amount)::bigint
       OR EXISTS (SELECT 1 FROM finance.transaction_tags qt JOIN core.tags qg ON qg.id = qt.tag_id
                  WHERE qt.transaction_id = t.id AND qg.name ILIKE '%' || sqlc.narg(q) || '%'))
  AND (sqlc.narg(kind)::text IS NULL OR t.kind = sqlc.narg(kind))
  -- tag_ids: punya salah satu tag ini. exclude_tag_ids: tidak punya satu pun.
  AND (COALESCE(cardinality(sqlc.arg(tag_ids)::uuid[]), 0) = 0 OR EXISTS (
         SELECT 1 FROM finance.transaction_tags it WHERE it.transaction_id = t.id AND it.tag_id = ANY(sqlc.arg(tag_ids)::uuid[])))
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags xt
                  WHERE xt.transaction_id = t.id AND xt.tag_id = ANY(sqlc.arg(exclude_tag_ids)::uuid[]))
  AND NOT (sqlc.arg(collapse_transfers)::bool AND t.kind = 'transfer' AND t.amount < 0)
) x;
