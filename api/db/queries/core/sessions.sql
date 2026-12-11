-- name: CreateSession :exec
INSERT INTO core.sessions (id, user_id, token_hash, user_agent, expires_at)
VALUES ($1, $2, $3, $4, $5);

-- name: GetSessionByTokenHash :one
SELECT s.id, s.user_id, s.expires_at, s.last_seen_at, u.timezone
FROM core.sessions s
JOIN core.users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.expires_at > now();

-- name: TouchSession :exec
UPDATE core.sessions SET last_seen_at = now(), expires_at = $2 WHERE id = $1;

-- name: DeleteSessionByTokenHash :exec
DELETE FROM core.sessions WHERE token_hash = $1;

-- name: DeleteExpiredSessions :exec
DELETE FROM core.sessions WHERE expires_at <= now();
