package finance

import "time"

// BillRule is when a bill falls due. Day 31 means the last day of the month.
type BillRule struct {
	Frequency string // monthly, yearly
	DueDay    int
	DueMonth  int // yearly only
	StartsOn  time.Time
	EndsOn    *time.Time
}

func dueIn(year int, month time.Month, day int) time.Time {
	last := date(year, month+1, 0).Day()
	return date(year, month, min(day, last))
}

// DueDates lists the due dates of a bill between from and to, both included. The schedule is
// computed from the rule every time; nothing about future dates is stored.
func DueDates(r BillRule, from, to time.Time) []time.Time {
	var out []time.Time
	if r.StartsOn.After(from) {
		from = r.StartsOn
	}
	if r.EndsOn != nil && r.EndsOn.Before(to) {
		to = *r.EndsOn
	}
	if to.Before(from) {
		return out
	}
	for m := date(from.Year(), from.Month(), 1); !m.After(to); m = m.AddDate(0, 1, 0) {
		if r.Frequency == "yearly" && int(m.Month()) != r.DueMonth {
			continue
		}
		d := dueIn(m.Year(), m.Month(), r.DueDay)
		if !d.Before(from) && !d.After(to) {
			out = append(out, d)
		}
	}
	return out
}

// StatementFor returns the charge window a card bill due on `due` asks for: the day after the
// previous statement up to the last statement date before the due date.
func StatementFor(due time.Time, statementDay int) (from, to time.Time) {
	to = dueIn(due.Year(), due.Month(), statementDay)
	if !to.Before(due) {
		to = dueIn(due.Year(), due.Month()-1, statementDay)
	}
	prev := dueIn(to.Year(), to.Month()-1, statementDay)
	return prev.AddDate(0, 0, 1), to
}

// InstallmentSplit divides instalment number n (counting from 1) into principal and interest.
// Principal is spread evenly (flat interest); the last instalment takes the rounding remainder.
func InstallmentSplit(principal, amount int64, total, n int) (pokok, bunga int64) {
	if total < 1 {
		return amount, 0
	}
	base := principal / int64(total)
	if n >= total {
		base = principal - base*int64(total-1)
	}
	pokok = min(base, amount)
	return pokok, amount - pokok
}
