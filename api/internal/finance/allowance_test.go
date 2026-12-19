package finance

import (
	"testing"
	"time"
)

func TestAllowance(t *testing.T) {
	per := Period{Start: date(2026, 11, 30), End: date(2026, 12, 27)}
	tests := []struct {
		name string
		from time.Time
		want int64
	}{
		{"started before the period", date(2026, 10, 1), 1_200_000},
		{"started on the first day", date(2026, 11, 30), 1_200_000},
		{"started with 9 of 28 days left", date(2026, 12, 19), 385_714},
		{"started on the last day", date(2026, 12, 27), 42_857},
		{"started after the period", date(2027, 1, 5), 1_200_000},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Allowance(1_200_000, per, tt.from); got != tt.want {
				t.Fatalf("got %d, want %d", got, tt.want)
			}
		})
	}
}
