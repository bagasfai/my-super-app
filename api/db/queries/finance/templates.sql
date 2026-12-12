-- name: CreateTemplate :one
INSERT INTO finance.templates (id, user_id, name, kind, category_id, account_id, default_amount, note,
                               window_start, window_end, weekdays, sort_order)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
        (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM finance.templates WHERE user_id = $2))
RETURNING *;

-- name: ListTemplates :many
SELECT * FROM finance.templates WHERE user_id = $1 ORDER BY sort_order, created_at;

-- name: GetTemplate :one
SELECT * FROM finance.templates WHERE id = $1 AND user_id = $2;

-- name: UpdateTemplate :one
-- Every field is sent, so a cleared amount or window really clears.
UPDATE finance.templates
SET name = $3, kind = $4, category_id = $5, account_id = $6, default_amount = $7, note = $8,
    window_start = $9, window_end = $10, weekdays = $11, active = $12
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteTemplate :exec
DELETE FROM finance.templates WHERE id = $1 AND user_id = $2;

-- name: TemplateTagsForUser :many
SELECT tt.template_id, tt.tag_id FROM finance.template_tags tt
JOIN finance.templates t ON t.id = tt.template_id
WHERE t.user_id = $1;

-- name: AddTemplateTag :exec
INSERT INTO finance.template_tags (template_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: ClearTemplateTags :exec
DELETE FROM finance.template_tags WHERE template_id = $1;

-- name: TemplatesUsedOn :many
SELECT DISTINCT template_id::uuid FROM finance.transactions
WHERE user_id = $1 AND txn_date = $2 AND template_id IS NOT NULL;

-- name: LastAccountPerTemplate :many
SELECT DISTINCT ON (template_id) template_id::uuid AS template_id, account_id
FROM finance.transactions
WHERE user_id = $1 AND template_id IS NOT NULL
ORDER BY template_id, txn_date DESC, created_at DESC;

-- name: CreateRule :one
INSERT INTO finance.rules (id, user_id, name, priority, match, fill) VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: ListRules :many
SELECT * FROM finance.rules WHERE user_id = $1 ORDER BY priority DESC, created_at;

-- name: UpdateRule :one
UPDATE finance.rules SET name = $3, priority = $4, match = $5, fill = $6, active = $7
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: DeleteRule :exec
DELETE FROM finance.rules WHERE id = $1 AND user_id = $2;
