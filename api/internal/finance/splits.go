package finance

import (
	"context"
	"encoding/json"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

const maxSplits = 12

// TxnSplit is one part of a receipt filed under its own category.
type TxnSplit struct {
	CategoryID    uuid.UUID `json:"category_id"`
	CategoryName  string    `json:"category_name"`
	CategoryColor *string   `json:"category_color"`
	Amount        int64     `json:"amount"`
	Note          *string   `json:"note"`
}

type SplitInput struct {
	CategoryID uuid.UUID `json:"category_id"`
	Amount     int64     `json:"amount"` // signed like the transaction
	Note       *string   `json:"note"`
}

func decodeSplits(raw []byte) []TxnSplit {
	out := []TxnSplit{}
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	return out
}

// CheckSplitSum is the rule a split must keep: two or more parts, each on the transaction's side of
// zero, adding up to its amount exactly.
func CheckSplitSum(f httpx.Fields, amount int64, parts []SplitInput) {
	if len(parts) == 0 {
		return
	}
	if len(parts) < 2 || len(parts) > maxSplits {
		f.Add("splits", "pecah jadi 2 sampai 12 bagian")
		return
	}
	var sum int64
	for _, sp := range parts {
		if sp.Amount == 0 || (sp.Amount < 0) != (amount < 0) {
			f.Add("splits", "tiap bagian harus diisi nominalnya")
			return
		}
		sum += sp.Amount
	}
	if sum != amount {
		f.Add("splits", "jumlah bagian harus sama dengan totalnya, selisih "+rupiah(amount-sum))
	}
}

// checkSplits validates the parts' categories against the transaction's kind.
func checkSplits(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, kind string, amount int64, parts []SplitInput) error {
	CheckSplitSum(f, amount, parts)
	for _, sp := range parts {
		cat, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: sp.CategoryID, UserID: p.UserID})
		switch {
		case dbx.IsNotFound(err):
			f.Add("splits", "ada kategori yang tidak ditemukan")
			return nil
		case err != nil:
			return err
		case cat.Kind != kind:
			f.Add("splits", "ada kategori yang bukan untuk "+kindLabel(kind))
			return nil
		case cat.ArchivedAt != nil:
			f.Add("splits", "ada kategori yang sudah diarsip")
			return nil
		}
	}
	return nil
}

// replaceSplits stores a transaction's parts, none removing the split.
func replaceSplits(ctx context.Context, q *findb.Queries, txnID uuid.UUID, parts []SplitInput) error {
	if err := q.DeleteSplitsForTxn(ctx, txnID); err != nil {
		return err
	}
	for i, sp := range parts {
		id, _ := uuid.NewV7()
		if err := q.CreateSplit(ctx, findb.CreateSplitParams{
			ID: id, TransactionID: txnID, CategoryID: sp.CategoryID, Amount: sp.Amount, Note: cleanNote(sp.Note), SortOrder: int32(i),
		}); err != nil {
			return err
		}
	}
	return nil
}
