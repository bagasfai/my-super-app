-- name: CreateGoal :one
INSERT INTO finance.goals (id, user_id, name, target_amount, target_date, account_id, per_period, color)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: ListGoals :many
SELECT g.*,
       COALESCE((SELECT SUM(a.amount) FROM finance.goal_allocations a WHERE a.goal_id = g.id), 0)::bigint AS saved,
       COALESCE((SELECT SUM(a.amount) FROM finance.goal_allocations a
                 WHERE a.goal_id = g.id AND a.amount > 0 AND NOT a.opening AND a.alloc_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)), 0)::bigint AS moved_in_period
FROM finance.goals g
WHERE g.user_id = sqlc.arg(user_id)
ORDER BY g.archived_at NULLS FIRST, g.created_at;

-- name: GetGoal :one
SELECT * FROM finance.goals WHERE id = $1 AND user_id = $2;

-- name: UpdateGoal :one
UPDATE finance.goals
SET name = $3, target_amount = $4, target_date = $5, account_id = $6, per_period = $7, color = $8, archived_at = $9
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: GoalSaved :one
SELECT COALESCE(SUM(amount), 0)::bigint FROM finance.goal_allocations WHERE goal_id = $1;

-- name: AllocatedInAccount :one
-- Everything earmarked for goals in one account, archived goals included: their money is still there.
SELECT COALESCE(SUM(a.amount), 0)::bigint
FROM finance.goal_allocations a JOIN finance.goals g ON g.id = a.goal_id
WHERE g.account_id = $1;

-- name: CreateAllocation :one
INSERT INTO finance.goal_allocations (id, user_id, goal_id, alloc_date, amount, transaction_id, note, opening)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: ListAllocations :many
SELECT a.*, t.transfer_group_id
FROM finance.goal_allocations a
LEFT JOIN finance.transactions t ON t.id = a.transaction_id
WHERE a.goal_id = $1 AND a.user_id = $2
ORDER BY a.alloc_date DESC, a.created_at DESC
LIMIT 50;

-- name: GetAllocation :one
SELECT * FROM finance.goal_allocations WHERE id = $1 AND user_id = $2;

-- name: DeleteAllocation :exec
DELETE FROM finance.goal_allocations WHERE id = $1 AND user_id = $2;

-- name: DeleteAllocationsForTxn :exec
DELETE FROM finance.goal_allocations WHERE transaction_id = $1;

-- name: CreateEvent :one
INSERT INTO finance.events (id, user_id, name, start_date, end_date, goal_id, notes)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: UpdateEvent :one
UPDATE finance.events SET name = $3, start_date = $4, end_date = $5, goal_id = $6, notes = $7
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: GetEvent :one
SELECT * FROM finance.events WHERE id = $1 AND user_id = $2;

-- name: ListEvents :many
SELECT * FROM finance.events WHERE user_id = $1 ORDER BY start_date DESC;

-- name: DeleteEvent :exec
DELETE FROM finance.events WHERE id = $1 AND user_id = $2;

-- name: CreateEventLine :exec
INSERT INTO finance.event_lines (id, event_id, name, amount, category_id, sort_order) VALUES ($1, $2, $3, $4, $5, $6);

-- name: ClearEventLines :exec
DELETE FROM finance.event_lines WHERE event_id = $1;

-- name: EventLinesForUser :many
SELECT l.* FROM finance.event_lines l JOIN finance.events e ON e.id = l.event_id
WHERE e.user_id = $1
ORDER BY l.event_id, l.sort_order;

-- name: EventSpending :many
-- Every expense filed under an event, with its category and parent so it can land on a line.
SELECT t.event_id::uuid AS event_id, t.id, t.amount, t.category_id, c.parent_id AS parent_category_id
FROM finance.transactions t
LEFT JOIN finance.categories c ON c.id = t.category_id
WHERE t.user_id = $1 AND t.event_id IS NOT NULL AND t.kind = 'expense';
