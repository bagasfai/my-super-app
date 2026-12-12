package finance

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func m16(v int16) *int16 { return &v }

func TestInWindow(t *testing.T) {
	tests := []struct {
		name       string
		m          int
		start, end *int16
		want       bool
	}{
		{"all day", 300, nil, nil, true},
		{"inside", 12 * 60, m16(11 * 60), m16(14 * 60), true},
		{"edge", 14 * 60, m16(11 * 60), m16(14 * 60), true},
		{"outside", 15 * 60, m16(11 * 60), m16(14 * 60), false},
		{"wraps late", 23*60 + 30, m16(22 * 60), m16(2 * 60), true},
		{"wraps early", 60, m16(22 * 60), m16(2 * 60), true},
		{"wraps miss", 12 * 60, m16(22 * 60), m16(2 * 60), false},
	}
	for _, tc := range tests {
		if got := InWindow(tc.m, tc.start, tc.end); got != tc.want {
			t.Errorf("%s: InWindow = %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestTemplateDue(t *testing.T) {
	sat := time.Date(2026, 12, 12, 12, 30, 0, 0, time.UTC) // Sabtu
	weekdaysOnly := int16(0b0011111)
	if !TemplateDue(true, 127, m16(11*60), m16(14*60), sat, false) {
		t.Error("lunch at 12:30 on any day should be due")
	}
	if TemplateDue(true, weekdaysOnly, m16(11*60), m16(14*60), sat, false) {
		t.Error("a weekday-only template should not show on Saturday")
	}
	if TemplateDue(true, 127, nil, nil, sat, true) {
		t.Error("a template used today should not show again")
	}
	if TemplateDue(false, 127, nil, nil, sat, false) {
		t.Error("an inactive template should not show")
	}
	if WeekdayBit(time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)) != 1 {
		t.Error("Senin should be bit 0")
	}
}

func TestRuleMatches(t *testing.T) {
	gopay := uuid.New()
	min := int64(50_000)
	tests := []struct {
		name string
		m    RuleMatch
		in   PrefillInput
		want bool
	}{
		{"note, any case", RuleMatch{NoteContains: "grab"}, PrefillInput{Note: "GrabCar ke kantor"}, true},
		{"note missing", RuleMatch{NoteContains: "grab"}, PrefillInput{Note: "gojek"}, false},
		{"empty rule never fires", RuleMatch{}, PrefillInput{Note: "apa saja"}, false},
		{"account and note", RuleMatch{NoteContains: "kopi", AccountID: &gopay}, PrefillInput{Note: "kopi", AccountID: &gopay}, true},
		{"wrong account", RuleMatch{NoteContains: "kopi", AccountID: &gopay}, PrefillInput{Note: "kopi"}, false},
		{"amount floor", RuleMatch{NoteContains: "makan", AmountMin: &min}, PrefillInput{Note: "makan", Amount: 75_000}, true},
		{"amount not typed", RuleMatch{NoteContains: "makan", AmountMin: &min}, PrefillInput{Note: "makan"}, false},
		{"other kind", RuleMatch{NoteContains: "gaji", Kind: "income"}, PrefillInput{Note: "gaji", Kind: "expense"}, false},
	}
	for _, tc := range tests {
		if got := tc.m.Matches(tc.in); got != tc.want {
			t.Errorf("%s: Matches = %v, want %v", tc.name, got, tc.want)
		}
	}
	rules := []Rule{
		{Name: "off", Active: false, Match: RuleMatch{NoteContains: "grab"}},
		{Name: "grab", Active: true, Match: RuleMatch{NoteContains: "grab"}},
		{Name: "grab food", Active: true, Match: RuleMatch{NoteContains: "grabfood"}},
	}
	if r := FirstMatch(rules, PrefillInput{Note: "grabfood"}); r == nil || r.Name != "grab" {
		t.Errorf("FirstMatch should take the first active rule in priority order, got %v", r)
	}
}
