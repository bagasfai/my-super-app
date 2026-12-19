-- name: CreateCategory :one
INSERT INTO finance.categories (id, user_id, parent_id, name, kind, system_key, icon, color, sort_order)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING *;

-- name: ListCategories :many
SELECT * FROM finance.categories
WHERE user_id = $1 AND (sqlc.arg(include_archived)::bool OR archived_at IS NULL)
ORDER BY kind, sort_order, name;

-- name: GetCategory :one
SELECT * FROM finance.categories WHERE id = $1 AND user_id = $2;

-- name: GetCategoryBySystemKey :one
SELECT * FROM finance.categories WHERE user_id = $1 AND system_key = $2;

-- name: UpdateCategory :one
UPDATE finance.categories
SET name        = COALESCE(sqlc.narg(name), name),
    icon        = COALESCE(sqlc.narg(icon), icon),
    color       = COALESCE(sqlc.narg(color), color),
    sort_order  = COALESCE(sqlc.narg(sort_order), sort_order),
    archived_at = CASE
                    WHEN sqlc.narg(archived)::bool IS NULL THEN archived_at
                    WHEN sqlc.narg(archived)::bool THEN COALESCE(archived_at, now())
                    ELSE NULL
                  END
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: TopCategories :many
SELECT c.*
FROM finance.categories c
JOIN finance.transactions t ON t.category_id = c.id
WHERE c.user_id = $1 AND c.archived_at IS NULL AND c.kind = 'expense'
  AND c.system_key IS NULL
  AND t.txn_date >= sqlc.arg(since)::date
GROUP BY c.id
ORDER BY count(*) DESC, c.sort_order
LIMIT $2;

-- name: DeleteCategory :execrows
DELETE FROM finance.categories WHERE id = $1 AND user_id = $2;

-- name: CountActiveChildren :one
SELECT count(*) FROM finance.categories
WHERE parent_id = $1 AND user_id = $2 AND archived_at IS NULL;
