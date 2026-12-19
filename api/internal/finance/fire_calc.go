package finance

import "time"

// fireWindowDays is how far back the FIRE calculator averages spending: one year, so yearly costs
// (insurance, mudik, gifts) are in it once.
const fireWindowDays = 365

// FireWindow is the stretch of days the calculator averages over: the last year up to today, but
// never before the first income or expense, since days before it were simply not recorded yet.
func FireWindow(today, first time.Time) (from, to time.Time, days int) {
	to = today
	from = today.AddDate(0, 0, -(fireWindowDays - 1))
	if first.After(from) {
		from = first
	}
	if from.After(to) {
		return to, to, 0
	}
	return from, to, int(to.Sub(from).Hours()/24) + 1
}

// MonthlyAverage turns a total over some days into an average month (365.25 / 12 days).
func MonthlyAverage(total int64, days int) int64 {
	if days <= 0 {
		return 0
	}
	return int64(float64(total)*365.25/12/float64(days) + 0.5)
}

// AgeFromBirthYear is the age reached this calendar year; the plan stores the year so it does not go stale.
func AgeFromBirthYear(today time.Time, birthYear int) int { return today.Year() - birthYear }
