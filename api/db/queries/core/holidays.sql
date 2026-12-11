-- name: ListHolidaysBetween :many
SELECT date, is_collective_leave FROM core.public_holidays
WHERE country = $1 AND date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date)
ORDER BY date;
