package finance

import (
	"testing"

	"github.com/google/uuid"
)

func TestAssignLine(t *testing.T) {
	var (
		makan, jajan, transport = uuid.New(), uuid.New(), uuid.New()
		catMakan, catKopi       = uuid.New(), uuid.New()
		catTransport, catBensin = uuid.New(), uuid.New()
		catHiburan              = uuid.New()
		tagDate, tagKantor      = uuid.New(), uuid.New()
		event                   = uuid.New()
	)
	idx := LineIndex{
		ByTag:      map[uuid.UUID]uuid.UUID{tagDate: jajan},
		ByCategory: map[uuid.UUID]uuid.UUID{catMakan: makan, catTransport: transport, catBensin: makan},
	}
	tests := []struct {
		name   string
		txn    BudgetTxn
		want   uuid.UUID
		wantOK bool
	}{
		{"category on a line", BudgetTxn{CategoryID: &catMakan}, makan, true},
		{"child falls back to its parent group", BudgetTxn{CategoryID: &catKopi, ParentCategoryID: &catMakan}, makan, true},
		{"child on its own line beats the parent", BudgetTxn{CategoryID: &catBensin, ParentCategoryID: &catTransport}, makan, true},
		{"tag beats category", BudgetTxn{CategoryID: &catMakan, TagIDs: []uuid.UUID{tagDate}}, jajan, true},
		{"tag not on any line is ignored", BudgetTxn{CategoryID: &catMakan, TagIDs: []uuid.UUID{tagKantor}}, makan, true},
		{"tag alone is enough", BudgetTxn{TagIDs: []uuid.UUID{tagKantor, tagDate}}, jajan, true},
		{"category not on any line", BudgetTxn{CategoryID: &catHiburan}, uuid.Nil, false},
		{"no category", BudgetTxn{}, uuid.Nil, false},
		{"event takes it out of the period budget", BudgetTxn{CategoryID: &catMakan, TagIDs: []uuid.UUID{tagDate}, EventID: &event}, uuid.Nil, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := AssignLine(tc.txn, idx)
			if got != tc.want || ok != tc.wantOK {
				t.Errorf("AssignLine() = %v, %v; want %v, %v", got, ok, tc.want, tc.wantOK)
			}
		})
	}
}
