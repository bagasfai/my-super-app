package finance

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestGoalDue(t *testing.T) {
	tests := []struct {
		name                            string
		target, saved, per, moved, want int64
	}{
		{"no plan", 10_000_000, 0, 0, 0, 0},
		{"nothing moved yet", 10_000_000, 2_000_000, 1_000_000, 0, 1_000_000},
		{"half moved", 10_000_000, 2_500_000, 1_000_000, 500_000, 500_000},
		{"moved more than planned", 10_000_000, 4_000_000, 1_000_000, 1_500_000, 0},
		{"almost there", 10_000_000, 9_700_000, 1_000_000, 0, 300_000},
		{"reached", 10_000_000, 10_000_000, 1_000_000, 0, 0},
	}
	for _, tc := range tests {
		if got := GoalDue(tc.target, tc.saved, tc.per, tc.moved); got != tc.want {
			t.Errorf("%s: GoalDue = %d, want %d", tc.name, got, tc.want)
		}
	}
}

func TestSuggestPerPeriod(t *testing.T) {
	today := time.Date(2026, 12, 12, 0, 0, 0, 0, time.UTC)
	june := time.Date(2027, 6, 30, 0, 0, 0, 0, time.UTC)
	if n := PeriodsUntil(today, june); n != 7 {
		t.Errorf("PeriodsUntil = %d, want 7 (Dec..Jun)", n)
	}
	if got := SuggestPerPeriod(10_000_000, 3_000_000, today, &june); got != 1_000_000 {
		t.Errorf("SuggestPerPeriod = %d, want 1.000.000", got)
	}
	if got := SuggestPerPeriod(10_000_000, 3_000_000, today, nil); got != 0 {
		t.Errorf("no target date should suggest nothing, got %d", got)
	}
	past := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	if got := SuggestPerPeriod(1_000_500, 0, today, &past); got != 1_001_000 {
		t.Errorf("overdue target asks for the rest now, rounded up, got %d", got)
	}
}

func TestAssignEventLine(t *testing.T) {
	food, transport, snacks := uuid.New(), uuid.New(), uuid.New()
	lines := []EventLine{{ID: uuid.New(), CategoryID: &transport}, {ID: uuid.New(), CategoryID: &food}, {ID: uuid.New()}}
	if got := AssignEventLine(lines, &food, nil); got == nil || *got != lines[1].ID {
		t.Error("food should land on the food line")
	}
	if got := AssignEventLine(lines, &snacks, &food); got == nil || *got != lines[1].ID {
		t.Error("a child category should land on its parent's line")
	}
	other := uuid.New()
	if got := AssignEventLine(lines, &other, nil); got == nil || *got != lines[2].ID {
		t.Error("an unmatched category goes to the line with no category")
	}
	if got := AssignEventLine(lines[:2], &other, nil); got != nil {
		t.Error("with no catch-all line, an unmatched category goes to Lainnya")
	}
}

func TestRupiah(t *testing.T) {
	for in, want := range map[int64]string{0: "0", 999: "999", 1000: "1.000", 1500000: "1.500.000", -25000: "-25.000"} {
		if got := rupiah(in); got != want {
			t.Errorf("rupiah(%d) = %q, want %q", in, got, want)
		}
	}
}
