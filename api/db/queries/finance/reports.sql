-- Reports read income and expense rows only: transfers move money between your own accounts, and
-- opening balances and adjustments are bookkeeping, not spending.

-- name: ReportCategoryTotals :many
SELECT t.category_id, t.kind, COALESCE(SUM(t.amount), 0)::bigint AS total, COUNT(*)::int AS n
FROM finance.txn_lines t
WHERE t.user_id = sqlc.arg(user_id) AND t.kind IN ('expense', 'income')
  AND t.txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags tt
                  WHERE tt.transaction_id = t.id AND tt.tag_id = ANY(sqlc.arg(exclude_tags)::uuid[]))
GROUP BY t.category_id, t.kind;

-- name: ReportDaily :many
SELECT t.txn_date,
       COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'income'), 0)::bigint AS income,
       COALESCE(-SUM(t.amount) FILTER (WHERE t.kind = 'expense'), 0)::bigint AS expense
FROM finance.txn_lines t
WHERE t.user_id = sqlc.arg(user_id) AND t.kind IN ('expense', 'income')
  AND t.txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags tt
                  WHERE tt.transaction_id = t.id AND tt.tag_id = ANY(sqlc.arg(exclude_tags)::uuid[]))
GROUP BY t.txn_date
ORDER BY t.txn_date;

-- name: ReportTopExpenses :many
SELECT t.id, t.txn_date, t.amount, t.note, t.category_id, t.slice_no, t.slice_of, t.line, a.name AS account_name, m.name AS merchant_name
FROM finance.txn_lines t
JOIN finance.accounts a ON a.id = t.account_id
LEFT JOIN finance.merchants m ON m.id = t.merchant_id
WHERE t.user_id = sqlc.arg(user_id) AND t.kind = 'expense'
  AND t.txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags tt
                  WHERE tt.transaction_id = t.id AND tt.tag_id = ANY(sqlc.arg(exclude_tags)::uuid[]))
ORDER BY t.amount, t.txn_date DESC
LIMIT sqlc.arg(max_rows);
