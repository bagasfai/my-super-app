-- name: GetIdempotencyKey :one
SELECT status_code, response FROM core.idempotency_keys
WHERE user_id = $1 AND key = $2 AND created_at > now() - interval '24 hours';

-- name: SaveIdempotencyKey :exec
INSERT INTO core.idempotency_keys (user_id, key, status_code, response)
VALUES ($1, $2, $3, $4)
ON CONFLICT (user_id, key) DO UPDATE
SET status_code = EXCLUDED.status_code, response = EXCLUDED.response, created_at = now();
