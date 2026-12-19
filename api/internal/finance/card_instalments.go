package finance

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

const (
	minCardInstalment = 2
	maxCardInstalment = 36
)

// SliceDate is the date slice k (from 0) of a split purchase counts on: the same day k months
// later, or the month's last day when it is shorter. finance.txn_lines does the same in SQL.
func SliceDate(first time.Time, k int) time.Time {
	return dueIn(first.Year(), first.Month()+time.Month(k), first.Day())
}

// BilledSlices is how many slices of a split purchase have reached their date by today.
func BilledSlices(first time.Time, count int, today time.Time) int {
	n := 0
	for n < count && !SliceDate(first, n).After(today) {
		n++
	}
	return n
}

// CardSplit is how the bank splits a card purchase. Monthly is what it bills each month, principal
// slice plus interest; 0 means interest-free. Fee is a one-time admin fee on the purchase date.
type CardSplit struct {
	Count   int16
	Monthly int64
	Fee     int64
}

// monthlyFor is the bill per month: as given, or the principal slice when left at 0.
func (c CardSplit) monthlyFor(amount int64) int64 {
	if c.Monthly == 0 {
		return -amount / int64(c.Count)
	}
	return c.Monthly
}

// checkCardInstalment validates a split on a purchase: only an expense on a credit card, 2-36 months,
// billing at least the principal slice each month.
func checkCardInstalment(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, accountID uuid.UUID, kind string, amount int64, c CardSplit) error {
	if c.Count == 0 {
		return nil
	}
	if c.Count < minCardInstalment || c.Count > maxCardInstalment {
		f.Add("installment_count", "harus 2-36 bulan")
		return nil
	}
	if kind != "expense" {
		f.Add("installment_count", "cuma untuk pengeluaran")
		return nil
	}
	if -amount < int64(c.Count) {
		f.Add("installment_count", "nominalnya terlalu kecil untuk dicicil")
		return nil
	}
	if base := -amount / int64(c.Count); c.Monthly != 0 && (c.Monthly < base || c.Monthly > -amount) {
		f.Add("installment_monthly", "minimal Rp"+rupiah(base)+" (pokok per bulan) dan tidak lebih dari harga belanjanya")
	}
	if c.Fee < 0 || c.Fee > -amount {
		f.Add("installment_fee", "harus 0 sampai harga belanjanya")
	}
	acc, err := q.GetAccount(ctx, findb.GetAccountParams{ID: accountID, UserID: p.UserID})
	if dbx.IsNotFound(err) {
		return nil // checkRefs already reported it
	}
	if err != nil {
		return err
	}
	if acc.Kind != "credit_card" {
		f.Add("installment_count", "cicilan cuma untuk belanja pakai kartu kredit")
	}
	return nil
}

// syncCardInstalment makes a purchase's split match c, a zero count removing it. The plan is rebuilt
// from the purchase each time, so an edited amount, date or card carries over.
func syncCardInstalment(ctx context.Context, q *findb.Queries, p platform.Principal, txnID, accountID uuid.UUID, date time.Time, amount int64, title string, c CardSplit) error {
	if err := q.DeleteInstallmentForTxn(ctx, findb.DeleteInstallmentForTxnParams{OriginTxnID: &txnID, UserID: p.UserID}); err != nil {
		return err
	}
	if c.Count == 0 {
		return nil
	}
	id, _ := uuid.NewV7()
	return q.CreateCardInstallment(ctx, findb.CreateCardInstallmentParams{
		ID: id, UserID: p.UserID, AccountID: accountID, Title: title, Principal: -amount,
		InstallmentAmount: c.monthlyFor(amount), TotalCount: c.Count, FirstDueDate: date, OriginTxnID: &txnID, FeeAmount: c.Fee,
	})
}

// instalmentTitle names the plan in Tagihan: the note, else the category, else a plain label.
func instalmentTitle(ctx context.Context, q *findb.Queries, p platform.Principal, note *string, categoryID *uuid.UUID) (string, error) {
	t := httpx.T(ctx, "Cicilan kartu")
	if n := cleanNote(note); n != nil {
		t = *n
	} else if categoryID != nil {
		c, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: *categoryID, UserID: p.UserID})
		if err != nil && !dbx.IsNotFound(err) {
			return "", err
		}
		if err == nil {
			t = c.Name
		}
	}
	r := []rune(t)
	if len(r) > 40 {
		r = r[:40]
	}
	return string(r), nil
}
