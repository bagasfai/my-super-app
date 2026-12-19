-- name: CreatePlan :one
INSERT INTO finance.budget_plans (id, user_id, name) VALUES ($1, $2, $3)
RETURNING *;

-- name: ListPlans :many
SELECT * FROM finance.budget_plans
WHERE user_id = $1 AND (sqlc.arg(include_archived)::bool OR archived_at IS NULL)
ORDER BY created_at;

-- name: GetPlan :one
SELECT * FROM finance.budget_plans WHERE id = $1 AND user_id = $2;

-- name: UpdatePlan :one
UPDATE finance.budget_plans
SET name        = COALESCE(sqlc.narg(name), name),
    archived_at = CASE
                    WHEN sqlc.narg(archived)::bool IS NULL THEN archived_at
                    WHEN sqlc.narg(archived)::bool THEN COALESCE(archived_at, now())
                    ELSE NULL
                  END
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: SetDefaultPlan :exec
UPDATE finance.settings SET default_plan_id = $2 WHERE user_id = $1;

-- name: CreateLine :one
INSERT INTO finance.budget_lines (id, plan_id, name, amount, reserve_remaining, rollover, sort_order)
VALUES ($1, $2, $3, $4, $5, $6,
        COALESCE((SELECT max(sort_order) + 1 FROM finance.budget_lines WHERE plan_id = $2), 0))
RETURNING *;

-- name: ListLinesForUser :many
SELECT l.* FROM finance.budget_lines l
JOIN finance.budget_plans p ON p.id = l.plan_id
WHERE p.user_id = $1
ORDER BY l.plan_id, l.sort_order, l.created_at;

-- name: ListLines :many
SELECT * FROM finance.budget_lines WHERE plan_id = $1 ORDER BY sort_order, created_at;

-- name: GetLine :one
SELECT l.* FROM finance.budget_lines l
JOIN finance.budget_plans p ON p.id = l.plan_id
WHERE l.id = $1 AND p.user_id = $2;

-- name: UpdateLine :one
UPDATE finance.budget_lines
SET name              = COALESCE(sqlc.narg(name), name),
    amount            = COALESCE(sqlc.narg(amount), amount),
    reserve_remaining = COALESCE(sqlc.narg(reserve_remaining), reserve_remaining),
    rollover          = COALESCE(sqlc.narg(rollover), rollover),
    sort_order        = COALESCE(sqlc.narg(sort_order), sort_order)
WHERE id = $1
RETURNING *;

-- name: DeleteLine :exec
DELETE FROM finance.budget_lines WHERE id = $1;

-- name: AddLineCategory :exec
INSERT INTO finance.budget_line_categories (line_id, plan_id, category_id) VALUES ($1, $2, $3);

-- name: AddLineTag :exec
INSERT INTO finance.budget_line_tags (line_id, plan_id, tag_id) VALUES ($1, $2, $3);

-- name: ClearLineCategories :exec
DELETE FROM finance.budget_line_categories WHERE line_id = $1;

-- name: ClearLineTags :exec
DELETE FROM finance.budget_line_tags WHERE line_id = $1;

-- name: LineCategoriesForUser :many
SELECT lc.line_id, lc.category_id FROM finance.budget_line_categories lc
JOIN finance.budget_plans p ON p.id = lc.plan_id
WHERE p.user_id = $1;

-- name: LineTagsForUser :many
SELECT lt.line_id, lt.tag_id FROM finance.budget_line_tags lt
JOIN finance.budget_plans p ON p.id = lt.plan_id
WHERE p.user_id = $1;

-- name: ListPeriodRows :many
SELECT * FROM finance.periods
WHERE user_id = $1 AND expected_start BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
ORDER BY expected_start;

-- name: GetPeriodRow :one
SELECT * FROM finance.periods WHERE id = $1 AND user_id = $2;

-- name: GetPeriodRowByExpected :one
SELECT * FROM finance.periods WHERE user_id = $1 AND expected_start = $2;

-- name: EnsurePeriodRow :exec
INSERT INTO finance.periods (id, user_id, expected_start, start_date, plan_id)
VALUES ($1, $2, $3, $3, (SELECT default_plan_id FROM finance.settings WHERE user_id = $2))
ON CONFLICT DO NOTHING;

-- name: SetPeriodPlan :one
UPDATE finance.periods SET plan_id = $3 WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: FillEmptyPeriodPlans :exec
UPDATE finance.periods SET plan_id = $2 WHERE user_id = $1 AND plan_id IS NULL AND start_date >= $3;

-- name: PeriodsBySalaryTxn :many
SELECT * FROM finance.periods WHERE user_id = $1 AND salary_txn_id = $2;

-- name: ResetPeriodStart :exec
UPDATE finance.periods SET start_date = expected_start, salary_txn_id = NULL WHERE id = $1;

-- name: SetPeriodSalary :exec
UPDATE finance.periods SET start_date = $2, salary_txn_id = $3 WHERE id = $1;

-- name: ExpensesForBudget :many
-- A purchase on an instalment plan counts one slice a month (see finance.txn_lines).
SELECT t.id, t.txn_date, t.amount, t.category_id, c.parent_id AS parent_category_id,
       (a.is_spendable OR a.is_liability)::bool AS from_wallet,
       COALESCE((SELECT array_agg(tt.tag_id ORDER BY tt.tag_id) FROM finance.transaction_tags tt
                 WHERE tt.transaction_id = t.id), '{}')::uuid[] AS tag_ids
FROM finance.txn_lines t
JOIN finance.accounts a ON a.id = t.account_id
LEFT JOIN finance.categories c ON c.id = t.category_id
WHERE t.user_id = $1 AND t.kind = 'expense' AND t.bill_id IS NULL AND t.event_id IS NULL AND t.txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date);

-- name: GetCategorySystemKey :one
SELECT system_key FROM finance.categories WHERE id = $1;

-- name: SettledLines :many
SELECT line_id FROM finance.budget_line_settlements WHERE period_id = $1;

-- name: SettleLine :exec
INSERT INTO finance.budget_line_settlements (period_id, line_id) VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: UnsettleLine :exec
DELETE FROM finance.budget_line_settlements WHERE period_id = $1 AND line_id = $2;
