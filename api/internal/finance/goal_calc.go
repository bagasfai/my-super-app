package finance

import (
	"strconv"
	"time"

	"github.com/google/uuid"
)

// GoalDue is what one goal still asks of this payday period: what is planned but not moved yet,
// capped at what the goal still needs. The sum over goals is A in Aman dipakai.
func GoalDue(target, saved, perPeriod, movedInPeriod int64) int64 {
	if perPeriod <= 0 {
		return 0
	}
	due := max(perPeriod-movedInPeriod, 0)
	return min(due, max(target-saved, 0))
}

// PeriodsUntil counts payday periods left until a date, treating a period as a month and counting
// the current one, so a goal due next month still has 2 periods (this one and the next).
func PeriodsUntil(today, target time.Time) int {
	if !target.After(today) {
		return 1
	}
	months := (target.Year()-today.Year())*12 + int(target.Month()) - int(today.Month())
	if target.Day() >= today.Day() {
		months++
	}
	return max(months, 1)
}

// SuggestPerPeriod spreads what is left evenly over the periods until the target date, rounded up
// to the next thousand so the number is easy to transfer.
func SuggestPerPeriod(target, saved int64, today time.Time, targetDate *time.Time) int64 {
	left := target - saved
	if left <= 0 || targetDate == nil {
		return 0
	}
	n := int64(PeriodsUntil(today, *targetDate))
	per := (left + n - 1) / n
	return (per + 999) / 1000 * 1000
}

// EventLine is the part of an event line that spending is matched against.
type EventLine struct {
	ID         uuid.UUID
	CategoryID *uuid.UUID
}

// AssignEventLine puts an event expense on the first line with its category, or its parent
// category. Failing that it goes on the first line with no category (the catch-all), else on no
// line (shown as "Lainnya").
func AssignEventLine(lines []EventLine, categoryID, parentID *uuid.UUID) *uuid.UUID {
	for _, match := range []*uuid.UUID{categoryID, parentID} {
		if match == nil {
			continue
		}
		for i := range lines {
			if lines[i].CategoryID != nil && *lines[i].CategoryID == *match {
				return &lines[i].ID
			}
		}
	}
	for i := range lines {
		if lines[i].CategoryID == nil {
			return &lines[i].ID
		}
	}
	return nil
}

// rupiah writes an amount with dots between thousands, the way the app shows money: 1500000 -> "1.500.000".
func rupiah(n int64) string {
	neg := n < 0
	if neg {
		n = -n
	}
	s := strconv.FormatInt(n, 10)
	out := make([]byte, 0, len(s)+len(s)/3)
	for i := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, s[i])
	}
	if neg {
		return "-" + string(out)
	}
	return string(out)
}
