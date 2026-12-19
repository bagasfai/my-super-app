-- name: GetFirePlan :one
SELECT * FROM finance.fire_plans WHERE user_id = $1;

-- name: UpsertFirePlan :one
INSERT INTO finance.fire_plans (user_id, birth_year, target_age, return_bp, inflation_bp,
                                monthly_contribution, monthly_spend, exclude_tags, emergency_goal_id, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
ON CONFLICT (user_id) DO UPDATE
SET birth_year = EXCLUDED.birth_year, target_age = EXCLUDED.target_age, return_bp = EXCLUDED.return_bp,
    inflation_bp = EXCLUDED.inflation_bp, monthly_contribution = EXCLUDED.monthly_contribution,
    monthly_spend = EXCLUDED.monthly_spend, exclude_tags = EXCLUDED.exclude_tags,
    emergency_goal_id = EXCLUDED.emergency_goal_id, updated_at = now()
RETURNING *;

-- name: FireFlows :one
-- Total pemasukan dan pengeluaran di jendela data, buat rata-rata bulanan di kalkulator FIRE.
SELECT COALESCE(SUM(t.amount) FILTER (WHERE t.kind = 'income'), 0)::bigint AS income,
       COALESCE(-SUM(t.amount) FILTER (WHERE t.kind = 'expense'), 0)::bigint AS expense
FROM finance.txn_lines t
WHERE t.user_id = sqlc.arg(user_id) AND t.kind IN ('expense', 'income')
  AND t.txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
  AND NOT EXISTS (SELECT 1 FROM finance.transaction_tags tt
                  WHERE tt.transaction_id = t.id AND tt.tag_id = ANY(sqlc.arg(exclude_tags)::uuid[]));

-- name: FirstActivityDate :one
-- Pemasukan/pengeluaran pertama (saldo awal tidak dihitung). Belum ada = jauh di depan, jadi jendela kosong.
SELECT COALESCE(MIN(txn_date), DATE '9999-12-31')::date FROM finance.transactions
WHERE user_id = $1 AND kind IN ('expense', 'income');
