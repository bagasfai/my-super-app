-- name: ListSavedFilters :many
SELECT * FROM finance.saved_filters WHERE user_id = $1 ORDER BY sort_order, created_at;

-- name: CreateSavedFilter :one
INSERT INTO finance.saved_filters (id, user_id, name, params, sort_order)
VALUES ($1, $2, $3, $4, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM finance.saved_filters WHERE user_id = $2))
RETURNING *;

-- name: UpdateSavedFilter :one
UPDATE finance.saved_filters SET name = $3, params = $4
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteSavedFilter :execrows
DELETE FROM finance.saved_filters WHERE id = $1 AND user_id = $2;
