package finance

import "testing"

func TestSliceDate(t *testing.T) {
	cases := []struct {
		first string
		k     int
		want  string
	}{
		{"2026-12-10", 0, "2026-12-10"},
		{"2026-12-10", 1, "2027-01-10"},
		{"2027-01-31", 1, "2027-02-28"},
		{"2027-01-31", 2, "2027-03-31"},
		{"2026-11-30", 3, "2027-02-28"},
	}
	for _, tc := range cases {
		if got := SliceDate(d(tc.first), tc.k); !got.Equal(d(tc.want)) {
			t.Errorf("SliceDate(%s, %d) = %s, want %s", tc.first, tc.k, got.Format("2006-01-02"), tc.want)
		}
	}
}

func TestBilledSlices(t *testing.T) {
	first := d("2026-10-15")
	cases := []struct {
		today string
		want  int
	}{
		{"2026-10-14", 0},
		{"2026-10-15", 1},
		{"2026-12-14", 2},
		{"2026-12-15", 3},
		{"2027-12-01", 6},
	}
	for _, tc := range cases {
		if got := BilledSlices(first, 6, d(tc.today)); got != tc.want {
			t.Errorf("BilledSlices(today %s) = %d, want %d", tc.today, got, tc.want)
		}
	}
}

func TestCardSplitMonthly(t *testing.T) {
	if got := (CardSplit{Count: 6}).monthlyFor(-3_000_000); got != 500_000 {
		t.Errorf("interest-free monthly = %d, want 500000", got)
	}
	if got := (CardSplit{Count: 6, Monthly: 545_000}).monthlyFor(-3_000_000); got != 545_000 {
		t.Errorf("monthly with interest = %d, want 545000", got)
	}
}
