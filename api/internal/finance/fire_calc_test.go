package finance

import (
	"testing"
	"time"
)

func TestFireWindow(t *testing.T) {
	today := time.Date(2026, 12, 19, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		name     string
		first    time.Time
		wantFrom time.Time
		wantDays int
	}{
		{"long history uses one year", time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC), time.Date(2025, 12, 20, 0, 0, 0, 0, time.UTC), 365},
		{"short history starts at first activity", time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC), time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC), 10},
		{"first activity today is one day", today, today, 1},
		{"future first activity is empty", today.AddDate(0, 0, 3), today, 0},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			from, to, days := FireWindow(today, c.first)
			if !from.Equal(c.wantFrom) || !to.Equal(today) || days != c.wantDays {
				t.Fatalf("got %s..%s (%d days), want from %s (%d days)", from.Format(time.DateOnly), to.Format(time.DateOnly), days, c.wantFrom.Format(time.DateOnly), c.wantDays)
			}
		})
	}
}

func TestMonthlyAverage(t *testing.T) {
	cases := []struct {
		total int64
		days  int
		want  int64
	}{
		{36_000_000, 365, 3_002_055}, // a year of 3 jt/month, slightly over since a year here is 365 days
		{1_000_000, 0, 0},
		{0, 30, 0},
		{3_000_000, 30, 3_043_750},
	}
	for _, c := range cases {
		if got := MonthlyAverage(c.total, c.days); got != c.want {
			t.Errorf("MonthlyAverage(%d, %d) = %d, want %d", c.total, c.days, got, c.want)
		}
	}
}

func TestAgeFromBirthYear(t *testing.T) {
	if got := AgeFromBirthYear(time.Date(2026, 12, 19, 0, 0, 0, 0, time.UTC), 1998); got != 28 {
		t.Fatalf("got %d, want 28", got)
	}
}
