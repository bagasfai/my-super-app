-- name: ListTags :many
SELECT * FROM core.tags WHERE user_id = $1 AND archived_at IS NULL ORDER BY name;

-- name: CreateTag :one
INSERT INTO core.tags (id, user_id, name, color) VALUES ($1, $2, $3, $4) RETURNING *;

-- name: CountOwnedTags :one
SELECT count(*) FROM core.tags WHERE user_id = $1 AND id = ANY(sqlc.arg(ids)::uuid[]);
