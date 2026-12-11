package finance

import (
	"testing"
	"time"
)

func d(s string) time.Time {
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic(err)
	}
	return t
}

func holidays(dates ...string) IsHoliday {
	set := map[time.Time]bool{}
	for _, s := range dates {
		set[d(s)] = true
	}
	return func(t time.Time) bool { return set[t] }
}

func TestPaydayIn(t *testing.T) {
	rule := PaydayRule{Day: 28, Shift: "next_workday"}
	tests := []struct {
		name     string
		year     int
		month    time.Month
		rule     PaydayRule
		holidays IsHoliday
		want     string
	}{
		{"weekday stays", 2026, time.December, rule, nil, "2026-12-28"},
		{"saturday moves to monday", 2026, time.November, rule, nil, "2026-11-30"},
		{"holiday on monday moves to tuesday", 2026, time.November, rule, holidays("2026-11-30"), "2026-12-01"},
		{"prev_workday goes back to friday", 2026, time.November, PaydayRule{Day: 28, Shift: "prev_workday"}, nil, "2026-11-27"},
		{"none keeps saturday", 2026, time.November, PaydayRule{Day: 28, Shift: "none"}, nil, "2026-11-28"},
		{"day 31 in february clamps to last day", 2026, time.February, PaydayRule{Day: 31, Shift: "none"}, nil, "2026-02-28"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := PaydayIn(tt.year, tt.month, tt.rule, tt.holidays)
			if !got.Equal(d(tt.want)) {
				t.Errorf("got %s, want %s", got.Format("2006-01-02"), tt.want)
			}
		})
	}
}

func TestPeriodAround(t *testing.T) {
	rule := PaydayRule{Day: 28, Shift: "next_workday"}
	tests := []struct {
		name       string
		on         string
		start, end string
	}{
		{"mid period (matches mockup)", "2026-12-11", "2026-11-30", "2026-12-27"},
		{"on payday starts new period", "2026-12-28", "2026-12-28", "2027-01-27"},
		{"day before payday", "2026-12-27", "2026-11-30", "2026-12-27"},
		{"on 28 Nov which is saturday, still old period", "2026-11-28", "2026-10-28", "2026-11-29"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			p := PeriodAround(d(tt.on), rule, nil)
			if !p.Start.Equal(d(tt.start)) || !p.End.Equal(d(tt.end)) {
				t.Errorf("got %s..%s, want %s..%s", p.Start.Format("2006-01-02"), p.End.Format("2006-01-02"), tt.start, tt.end)
			}
		})
	}
}
