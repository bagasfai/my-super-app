package finance

import "time"

// Allowance is a budget line's amount for one period. When the user started recording inside
// the period, what they spent before that day was never recorded, so only the share of the
// period's days from that day on counts. Periods that began on or after that day get it in full.
func Allowance(amount int64, per Period, trackedFrom time.Time) int64 {
	if !trackedFrom.After(per.Start) || trackedFrom.After(per.End) {
		return amount
	}
	total := daysBetween(per.Start, per.End) + 1
	left := daysBetween(trackedFrom, per.End) + 1
	return amount * int64(left) / int64(total)
}
