package finance

import "time"

// PaydayRule is the user's payday setting: a day of the month plus how to move it off non-working days.
type PaydayRule struct {
	Day   int    // 1-31; 31 means the last day of the month
	Shift string // next_workday, prev_workday, none
}

// Period is one payday-to-payday window. End is the day before the next payday.
type Period struct {
	Start time.Time
	End   time.Time
}

// Days counts the days in the period, both ends included.
func (p Period) Days() int { return daysBetween(p.Start, p.End) + 1 }

func (p Period) Contains(d time.Time) bool { return !d.Before(p.Start) && !d.After(p.End) }

// IsHoliday answers whether a date is a public holiday the payday should avoid.
type IsHoliday func(time.Time) bool

func date(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

func daysBetween(a, b time.Time) int { return int(b.Sub(a).Hours() / 24) }

// PaydayIn returns the actual payday for a month after shifting it off weekends and holidays.
func PaydayIn(year int, month time.Month, rule PaydayRule, isHoliday IsHoliday) time.Time {
	last := date(year, month+1, 0).Day()
	day := min(rule.Day, last)
	d := date(year, month, day)
	step := 0
	switch rule.Shift {
	case "next_workday":
		step = 1
	case "prev_workday":
		step = -1
	}
	if step == 0 {
		return d
	}
	for isOff(d, isHoliday) {
		d = d.AddDate(0, 0, step)
	}
	return d
}

func isOff(d time.Time, isHoliday IsHoliday) bool {
	wd := d.Weekday()
	return wd == time.Saturday || wd == time.Sunday || (isHoliday != nil && isHoliday(d))
}

// PeriodAround returns the period that contains d.
func PeriodAround(d time.Time, rule PaydayRule, isHoliday IsHoliday) Period {
	pay := PaydayIn(d.Year(), d.Month(), rule, isHoliday)
	var start, next time.Time
	if !d.Before(pay) {
		start = pay
		next = PaydayIn(d.Year(), d.Month()+1, rule, isHoliday)
	} else {
		start = PaydayIn(d.Year(), d.Month()-1, rule, isHoliday)
		next = pay
	}
	// A shifted payday can spill into the next month (28 Feb -> 2 Mar), so check once more.
	if !d.Before(next) {
		start = next
		next = PaydayIn(next.Year(), next.Month()+1, rule, isHoliday)
	}
	return Period{Start: start, End: next.AddDate(0, 0, -1)}
}

// expectedPaydays lists the rule's paydays from two months before d to two months after, in order.
func expectedPaydays(d time.Time, rule PaydayRule, isHoliday IsHoliday) []time.Time {
	out := make([]time.Time, 0, 5)
	for m := -2; m <= 2; m++ {
		first := date(d.Year(), d.Month()+time.Month(m), 1)
		out = append(out, PaydayIn(first.Year(), first.Month(), rule, isHoliday))
	}
	return out
}

// PeriodFor is PeriodAround with the real salary dates applied. actual maps an expected payday to
// the day the salary really arrived; paydays missing from the map start on the expected day.
// It also returns the expected payday the period belongs to, which is how period rows are keyed.
func PeriodFor(d time.Time, rule PaydayRule, isHoliday IsHoliday, actual map[time.Time]time.Time) (Period, time.Time) {
	expected := expectedPaydays(d, rule, isHoliday)
	starts := make([]time.Time, len(expected))
	for i, e := range expected {
		starts[i] = e
		if a, ok := actual[e]; ok {
			starts[i] = a
		}
	}
	for i := len(starts) - 2; i >= 0; i-- {
		if !d.Before(starts[i]) && d.Before(starts[i+1]) {
			return Period{Start: starts[i], End: starts[i+1].AddDate(0, 0, -1)}, expected[i]
		}
	}
	p := PeriodAround(d, rule, isHoliday)
	return p, p.Start
}

// NearestPayday returns the expected payday within maxDays of d, if there is one.
// A salary that lands near a payday moves that period's start to the salary date.
func NearestPayday(d time.Time, rule PaydayRule, isHoliday IsHoliday, maxDays int) (time.Time, bool) {
	best, found := time.Time{}, false
	for _, e := range expectedPaydays(d, rule, isHoliday) {
		gap := daysBetween(e, d)
		if gap < 0 {
			gap = -gap
		}
		if gap <= maxDays && (!found || gap < abs(daysBetween(best, d))) {
			best, found = e, true
		}
	}
	return best, found
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}
