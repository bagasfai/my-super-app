-- name: CreateSettings :exec
INSERT INTO finance.settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING;

-- name: GetSettings :one
SELECT * FROM finance.settings WHERE user_id = $1;

-- name: UpdateSettings :one
UPDATE finance.settings
SET payday_day             = COALESCE(sqlc.narg(payday_day), payday_day),
    payday_shift           = COALESCE(sqlc.narg(payday_shift), payday_shift),
    count_collective_leave = COALESCE(sqlc.narg(count_collective_leave), count_collective_leave)
WHERE user_id = $1
RETURNING *;
