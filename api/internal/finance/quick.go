package finance

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

// WeekdayBit maps a date to its bit in a template's weekdays mask: Senin is bit 0, Minggu bit 6.
func WeekdayBit(t time.Time) int16 {
	return 1 << ((int(t.Weekday()) + 6) % 7)
}

// InWindow reports whether minute-of-day m falls in [start, end]. An end before the start wraps
// past midnight, so 22:00-02:00 covers 23:30 and 01:00. A missing window means all day.
func InWindow(m int, start, end *int16) bool {
	if start == nil || end == nil {
		return true
	}
	s, e := int(*start), int(*end)
	if s <= e {
		return m >= s && m <= e
	}
	return m >= s || m <= e
}

// TemplateDue says whether a template should be offered now: it is active, today is one of its
// days, the time is inside its window, and it has not been used today yet.
func TemplateDue(active bool, weekdays int16, start, end *int16, now time.Time, usedToday bool) bool {
	return active && !usedToday && weekdays&WeekdayBit(now) != 0 && InWindow(now.Hour()*60+now.Minute(), start, end)
}

// RuleMatch is what a rule looks for. Empty fields match anything, and every set field must match.
type RuleMatch struct {
	NoteContains string     `json:"note_contains,omitempty"`
	AccountID    *uuid.UUID `json:"account_id,omitempty"`
	Kind         string     `json:"kind,omitempty"`
	AmountMin    *int64     `json:"amount_min,omitempty"` // positive rupiah
	AmountMax    *int64     `json:"amount_max,omitempty"`
}

// RuleFill is what a matching rule puts in the form.
type RuleFill struct {
	CategoryID *uuid.UUID  `json:"category_id,omitempty"`
	TagIDs     []uuid.UUID `json:"tag_ids,omitempty"`
}

// PrefillInput is the part of the form typed so far.
type PrefillInput struct {
	Note      string     `json:"note"`
	AccountID *uuid.UUID `json:"account_id"`
	Kind      string     `json:"kind"`
	Amount    int64      `json:"amount"` // positive rupiah, 0 when not typed yet
}

// Matches checks one rule against the form. A rule with nothing to match never fires, so an empty
// rule cannot take over every entry. The note check ignores case.
func (m RuleMatch) Matches(in PrefillInput) bool {
	if m.NoteContains == "" && m.AccountID == nil && m.AmountMin == nil && m.AmountMax == nil {
		return false
	}
	if m.NoteContains != "" && !strings.Contains(strings.ToLower(in.Note), strings.ToLower(strings.TrimSpace(m.NoteContains))) {
		return false
	}
	if m.AccountID != nil && (in.AccountID == nil || *in.AccountID != *m.AccountID) {
		return false
	}
	if m.Kind != "" && in.Kind != "" && m.Kind != in.Kind {
		return false
	}
	if m.AmountMin != nil && (in.Amount == 0 || in.Amount < *m.AmountMin) {
		return false
	}
	if m.AmountMax != nil && (in.Amount == 0 || in.Amount > *m.AmountMax) {
		return false
	}
	return true
}

// Rule is a decoded rule, in priority order when it comes from ListRules.
type Rule struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Priority int32     `json:"priority"`
	Match    RuleMatch `json:"match"`
	Fill     RuleFill  `json:"fill"`
	Active   bool      `json:"active"`
}

// FirstMatch returns the first active rule that matches, rules being sorted by priority already.
func FirstMatch(rules []Rule, in PrefillInput) *Rule {
	for i := range rules {
		if rules[i].Active && rules[i].Match.Matches(in) {
			return &rules[i]
		}
	}
	return nil
}
