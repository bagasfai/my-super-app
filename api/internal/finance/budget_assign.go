package finance

import "github.com/google/uuid"

// BudgetTxn is what AssignLine needs to know about an expense.
type BudgetTxn struct {
	CategoryID       *uuid.UUID
	ParentCategoryID *uuid.UUID
	TagIDs           []uuid.UUID
	EventID          *uuid.UUID
}

// LineIndex maps the active plan's tags and categories to the budget line that holds them.
type LineIndex struct {
	ByTag      map[uuid.UUID]uuid.UUID
	ByCategory map[uuid.UUID]uuid.UUID
}

// AssignLine decides which budget line an expense counts against, so every expense is counted in
// exactly one place. Order: an event takes it out of the period budget; then a tag on a line wins;
// then the category itself; then its parent group. ok is false for "Di luar anggaran".
func AssignLine(t BudgetTxn, idx LineIndex) (line uuid.UUID, ok bool) {
	if t.EventID != nil {
		return uuid.Nil, false
	}
	for _, tag := range t.TagIDs {
		if line, ok := idx.ByTag[tag]; ok {
			return line, true
		}
	}
	for _, cat := range []*uuid.UUID{t.CategoryID, t.ParentCategoryID} {
		if cat == nil {
			continue
		}
		if line, ok := idx.ByCategory[*cat]; ok {
			return line, true
		}
	}
	return uuid.Nil, false
}
