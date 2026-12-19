-- name: CreateUser :one
INSERT INTO core.users (id, email, password_hash, display_name, timezone, prefs)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: GetUserByEmail :one
SELECT * FROM core.users WHERE email = $1;

-- name: GetUserByID :one
SELECT * FROM core.users WHERE id = $1;

-- name: UpdateUserProfile :one
UPDATE core.users
SET display_name = COALESCE(sqlc.narg(display_name), display_name),
    timezone     = COALESCE(sqlc.narg(timezone), timezone),
    prefs        = COALESCE(sqlc.narg(prefs), prefs),
    updated_at   = now()
WHERE id = $1
RETURNING *;

-- name: SetUserLanguage :one
UPDATE core.users
SET prefs = prefs || jsonb_build_object('language', sqlc.arg(language)::text),
    updated_at = now()
WHERE id = $1
RETURNING *;
