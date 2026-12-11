-- name: CreateAccount :one
INSERT INTO finance.accounts (id, user_id, name, kind, is_spendable, credit_limit, statement_day, due_day, icon, color, sort_order)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
RETURNING *;

-- name: ListAccountsWithBalance :many
SELECT a.*,
       COALESCE(b.balance, 0)::bigint AS balance
FROM finance.accounts a
LEFT JOIN (
  SELECT account_id, SUM(amount)::bigint AS balance
  FROM finance.transactions
  WHERE finance.transactions.user_id = sqlc.arg(user_id)
  GROUP BY account_id
) b ON b.account_id = a.id
WHERE a.user_id = sqlc.arg(user_id)
  AND (sqlc.arg(include_archived)::bool OR a.archived_at IS NULL)
ORDER BY a.sort_order, a.created_at;

-- name: GetAccountWithBalance :one
SELECT a.*,
       COALESCE((SELECT SUM(t.amount) FROM finance.transactions t WHERE t.account_id = a.id), 0)::bigint AS balance
FROM finance.accounts a
WHERE a.id = $1 AND a.user_id = $2;

-- name: GetAccount :one
SELECT * FROM finance.accounts WHERE id = $1 AND user_id = $2;

-- name: UpdateAccount :one
UPDATE finance.accounts
SET name          = COALESCE(sqlc.narg(name), name),
    is_spendable  = COALESCE(sqlc.narg(is_spendable), is_spendable),
    credit_limit  = COALESCE(sqlc.narg(credit_limit), credit_limit),
    statement_day = COALESCE(sqlc.narg(statement_day), statement_day),
    due_day       = COALESCE(sqlc.narg(due_day), due_day),
    icon          = COALESCE(sqlc.narg(icon), icon),
    color         = COALESCE(sqlc.narg(color), color),
    sort_order    = COALESCE(sqlc.narg(sort_order), sort_order),
    archived_at   = CASE
                      WHEN sqlc.narg(archived)::bool IS NULL THEN archived_at
                      WHEN sqlc.narg(archived)::bool THEN COALESCE(archived_at, now())
                      ELSE NULL
                    END
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: AccountBalance :one
SELECT COALESCE(SUM(amount), 0)::bigint FROM finance.transactions WHERE account_id = $1;

-- name: LastUsedDates :many
-- Kapan terakhir tiap akun dipakai (selain saldo awal), buat layar Wallet.
SELECT account_id, MAX(txn_date)::date AS last_date
FROM finance.transactions
WHERE user_id = $1 AND kind <> 'opening'
GROUP BY account_id;
