-- name: GetBillsFeed :one
SELECT token, created_at, last_fetched_at FROM core.calendar_feeds
WHERE user_id = $1 AND kind = 'bills';

-- name: UpsertBillsFeed :one
INSERT INTO core.calendar_feeds (id, user_id, kind, token) VALUES ($1, $2, 'bills', $3)
ON CONFLICT (user_id, kind) DO UPDATE SET token = EXCLUDED.token, created_at = now(), last_fetched_at = NULL
RETURNING token, created_at, last_fetched_at;

-- name: DeleteBillsFeed :exec
DELETE FROM core.calendar_feeds WHERE user_id = $1 AND kind = 'bills';

-- name: TouchFeedByToken :one
UPDATE core.calendar_feeds f SET last_fetched_at = now()
FROM core.users u
WHERE f.token = $1 AND f.kind = 'bills' AND u.id = f.user_id
RETURNING f.user_id, u.timezone, COALESCE(u.prefs->>'language', 'id')::text AS language;
