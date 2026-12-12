package finance

import (
	"testing"
	"time"
)

func dates(ts []time.Time) []string {
	out := make([]string, len(ts))
	for i, t := range ts {
		out[i] = t.Format(time.DateOnly)
	}
	return out
}

func TestDueDates(t *testing.T) {
	end := d("2027-02-10")
	tests := []struct {
		name     string
		rule     BillRule
		from, to string
		want     []string
	}{
		{"monthly", BillRule{Frequency: "monthly", DueDay: 5, StartsOn: d("2026-01-01")}, "2026-11-30", "2027-02-27", []string{"2026-12-05", "2027-01-05", "2027-02-05"}},
		{"day 31 is the last day", BillRule{Frequency: "monthly", DueDay: 31, StartsOn: d("2026-01-01")}, "2027-01-01", "2027-03-31", []string{"2027-01-31", "2027-02-28", "2027-03-31"}},
		{"not before it starts", BillRule{Frequency: "monthly", DueDay: 5, StartsOn: d("2027-01-01")}, "2026-11-30", "2027-02-27", []string{"2027-01-05", "2027-02-05"}},
		{"not after it ends", BillRule{Frequency: "monthly", DueDay: 5, StartsOn: d("2026-01-01"), EndsOn: &end}, "2026-11-30", "2027-04-30", []string{"2026-12-05", "2027-01-05", "2027-02-05"}},
		{"yearly", BillRule{Frequency: "yearly", DueDay: 20, DueMonth: 3, StartsOn: d("2026-01-01")}, "2026-01-01", "2028-12-31", []string{"2026-03-20", "2027-03-20", "2028-03-20"}},
		{"window inside a month", BillRule{Frequency: "monthly", DueDay: 5, StartsOn: d("2026-01-01")}, "2026-12-06", "2026-12-31", []string{}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := dates(DueDates(tc.rule, d(tc.from), d(tc.to)))
			if len(got) != len(tc.want) {
				t.Fatalf("DueDates = %v, want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("DueDates = %v, want %v", got, tc.want)
				}
			}
		})
	}
}

func TestStatementFor(t *testing.T) {
	tests := []struct {
		due      string
		day      int
		from, to string
	}{
		{"2027-01-02", 14, "2026-11-15", "2026-12-14"},
		{"2026-12-28", 14, "2026-11-15", "2026-12-14"},
		{"2026-12-14", 14, "2026-10-15", "2026-11-14"},
		{"2027-03-10", 31, "2027-02-01", "2027-02-28"},
	}
	for _, tc := range tests {
		from, to := StatementFor(d(tc.due), tc.day)
		if from.Format(time.DateOnly) != tc.from || to.Format(time.DateOnly) != tc.to {
			t.Errorf("StatementFor(%s, %d) = %s..%s, want %s..%s", tc.due, tc.day, from.Format(time.DateOnly), to.Format(time.DateOnly), tc.from, tc.to)
		}
	}
}

func TestInstallmentSplit(t *testing.T) {
	tests := []struct {
		name                 string
		principal, amount    int64
		total, n             int
		wantPokok, wantBunga int64
	}{
		{"flat interest", 3_000_000, 550_000, 6, 1, 500_000, 50_000},
		{"last one takes the remainder", 1_000_000, 400_000, 3, 3, 333_334, 66_666},
		{"middle one", 1_000_000, 400_000, 3, 2, 333_333, 66_667},
		{"no interest", 1_200_000, 100_000, 12, 5, 100_000, 0},
	}
	for _, tc := range tests {
		p, b := InstallmentSplit(tc.principal, tc.amount, tc.total, tc.n)
		if p != tc.wantPokok || b != tc.wantBunga {
			t.Errorf("%s: InstallmentSplit = %d, %d; want %d, %d", tc.name, p, b, tc.wantPokok, tc.wantBunga)
		}
	}
}
