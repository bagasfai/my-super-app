package finance

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// Txn is how a transaction leaves the API. A transfer shows as its incoming leg,
// carrying the source account, so the list reads "BCA → GoPay" once.
type Txn struct {
	ID              uuid.UUID  `json:"id"`
	AccountID       uuid.UUID  `json:"account_id"`
	AccountName     string     `json:"account_name"`
	FromAccountID   *uuid.UUID `json:"from_account_id,omitempty"`
	FromAccountName *string    `json:"from_account_name,omitempty"`
	TxnDate         httpx.Date `json:"txn_date"`
	Amount          int64      `json:"amount"`
	Kind            string     `json:"kind"`
	CategoryID      *uuid.UUID `json:"category_id"`
	CategoryName    *string    `json:"category_name"`
	CategoryParent  *string    `json:"category_parent"`
	CategoryColor   *string    `json:"category_color"`
	Note            *string    `json:"note"`
	TransferGroupID *uuid.UUID `json:"transfer_group_id"`
	EventID         *uuid.UUID `json:"event_id"`
	EventName       *string    `json:"event_name"`
	Tags            []string   `json:"tags"`
	CreatedAt       time.Time  `json:"created_at"`
	InstallmentOf   int        `json:"installment_count,omitempty"`   // months a card purchase is split into
	InstallmentPer  int64      `json:"installment_monthly,omitempty"` // what the bank bills a month, interest included
	InstallmentFee  int64      `json:"installment_fee,omitempty"`
	Splits          []TxnSplit `json:"splits"` // empty unless the receipt is split across categories
}

func toTxn(r findb.ListTransactionsRow) Txn {
	t := Txn{
		ID: r.ID, AccountID: r.AccountID, AccountName: r.AccountName, FromAccountName: r.FromAccountName,
		TxnDate: httpx.NewDate(r.TxnDate), Amount: r.Amount, Kind: r.Kind, CategoryID: r.CategoryID,
		CategoryName: r.CategoryName, CategoryParent: r.CategoryParentName, CategoryColor: r.CategoryColor,
		Note: r.Note, TransferGroupID: r.TransferGroupID, Tags: r.Tags, CreatedAt: r.CreatedAt,
		EventID: r.EventID, EventName: r.EventName, InstallmentOf: int(r.InstallmentCount),
		InstallmentPer: r.InstallmentMonthly, InstallmentFee: r.InstallmentFee, Splits: decodeSplits(r.Splits),
	}
	if r.FromAccountID != nil {
		t.FromAccountID = r.FromAccountID
	}
	if t.Tags == nil {
		t.Tags = []string{}
	}
	return t
}

type TxnFilter struct {
	From       *time.Time
	To         *time.Time
	AccountID  *uuid.UUID
	EventID    *uuid.UUID
	CategoryID *uuid.UUID
	Q          *string
	Kind       *string     // expense, income, transfer
	TagIDs     []uuid.UUID // punya salah satu
	ExcludeTag []uuid.UUID // tidak punya satu pun
	Cursor     string
	Limit      int32
}

// Cursor = base64("2026-12-11|<uuid>"): the last row seen. Keyset paging never skips or repeats
// rows when new transactions are added while you scroll.
func encodeCursor(t Txn) string {
	return base64.RawURLEncoding.EncodeToString([]byte(t.TxnDate.Format(httpx.DateLayout) + "|" + t.ID.String()))
}

func decodeCursor(c string) (time.Time, uuid.UUID, error) {
	raw, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil {
		return time.Time{}, uuid.Nil, httpx.BadRequest("cursor tidak valid")
	}
	dateStr, idStr, ok := strings.Cut(string(raw), "|")
	d, okDate := httpx.ParseDate(dateStr)
	id, errID := uuid.Parse(idStr)
	if !ok || !okDate || errID != nil {
		return time.Time{}, uuid.Nil, httpx.BadRequest("cursor tidak valid")
	}
	return d, id, nil
}

func (s *Service) ListTransactions(ctx context.Context, p platform.Principal, f TxnFilter) ([]Txn, string, error) {
	limit := f.Limit
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	params := findb.ListTransactionsParams{
		UserID: p.UserID, FromDate: f.From, ToDate: f.To, AccountID: f.AccountID, EventID: f.EventID, CategoryID: f.CategoryID, Q: f.Q,
		QAmount: searchAmount(f.Q), Kind: f.Kind, TagIds: nonNilIDs(f.TagIDs), ExcludeTagIds: nonNilIDs(f.ExcludeTag),
		CollapseTransfers: f.AccountID == nil,
		RowLimit:          limit + 1, // one extra row tells us whether there is a next page
	}
	if f.Cursor != "" {
		d, id, err := decodeCursor(f.Cursor)
		if err != nil {
			return nil, "", err
		}
		params.CursorDate, params.CursorID = &d, &id
	}
	rows, err := s.q.ListTransactions(ctx, params)
	if err != nil {
		return nil, "", err
	}
	next := ""
	if len(rows) > int(limit) {
		rows = rows[:limit]
		next = "x"
	}
	out := make([]Txn, 0, len(rows))
	for _, r := range rows {
		out = append(out, toTxn(r))
	}
	if next != "" {
		next = encodeCursor(out[len(out)-1])
	}
	return out, next, nil
}

func (s *Service) GetTransaction(ctx context.Context, p platform.Principal, id uuid.UUID) (Txn, error) {
	return getTxn(ctx, s.q, p.UserID, id)
}

func getTxn(ctx context.Context, q *findb.Queries, userID, id uuid.UUID) (Txn, error) {
	rows, err := q.ListTransactions(ctx, findb.ListTransactionsParams{UserID: userID, ID: &id, RowLimit: 1,
		TagIds: []uuid.UUID{}, ExcludeTagIds: []uuid.UUID{}})
	if err != nil {
		return Txn{}, err
	}
	if len(rows) == 0 {
		return Txn{}, httpx.NotFound("Transaksi")
	}
	return toTxn(rows[0]), nil
}

type CreateTxnInput struct {
	AccountID  uuid.UUID   `json:"account_id"`
	TxnDate    httpx.Date  `json:"txn_date"`
	Amount     int64       `json:"amount"` // signed: expense negative, income positive
	Kind       string      `json:"kind"`
	CategoryID *uuid.UUID  `json:"category_id"`
	Note       *string     `json:"note"`
	TagIDs     []uuid.UUID `json:"tag_ids"`
	TemplateID *uuid.UUID  `json:"template_id"` // set when the entry came from a suggestion
	EventID    *uuid.UUID  `json:"event_id"`    // files the expense under an Acara
	// InstallmentCount splits a credit card purchase into monthly slices in reports and statements.
	InstallmentCount   int16 `json:"installment_count"`
	InstallmentMonthly int64 `json:"installment_monthly"` // billed a month, interest included; 0 = interest-free
	InstallmentFee     int64 `json:"installment_fee"`     // one-time admin fee
	// Splits files parts of the receipt under their own categories; the first part's category
	// becomes the transaction's.
	Splits []SplitInput `json:"splits"`
}

// checkRefs validates that every referenced row belongs to the user. IDs from the body are never trusted.
func (s *Service) checkRefs(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, accountID uuid.UUID, categoryID *uuid.UUID, kind string, tagIDs []uuid.UUID) error {
	acc, err := q.GetAccount(ctx, findb.GetAccountParams{ID: accountID, UserID: p.UserID})
	switch {
	case dbx.IsNotFound(err):
		f.Add("account_id", "akun tidak ditemukan")
	case err != nil:
		return err
	case acc.ArchivedAt != nil:
		f.Add("account_id", "akun sudah diarsip")
	}
	if categoryID == nil {
		f.Add("category_id", "wajib dipilih")
	} else {
		cat, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: *categoryID, UserID: p.UserID})
		switch {
		case dbx.IsNotFound(err):
			f.Add("category_id", "kategori tidak ditemukan")
		case err != nil:
			return err
		case cat.Kind != kind:
			f.Add("category_id", "kategori ini bukan untuk "+kindLabel(kind))
		case cat.ArchivedAt != nil:
			f.Add("category_id", "kategori sudah diarsip")
		}
	}
	if len(tagIDs) > 0 {
		n, err := s.tags.CountOwnedTags(ctx, coredb.CountOwnedTagsParams{UserID: p.UserID, Ids: tagIDs})
		if err != nil {
			return err
		}
		if int(n) != len(uniq(tagIDs)) {
			f.Add("tag_ids", "ada tag yang tidak ditemukan")
		}
	}
	return nil
}

func kindLabel(kind string) string {
	if kind == "income" {
		return "pemasukan"
	}
	return "pengeluaran"
}

func uniq(ids []uuid.UUID) []uuid.UUID {
	seen := map[uuid.UUID]bool{}
	out := ids[:0:0]
	for _, id := range ids {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}

func checkAmountSign(f httpx.Fields, kind string, amount int64) {
	switch {
	case amount == 0:
		f.Add("amount", "wajib diisi")
	case kind == "expense" && amount > 0:
		f.Add("amount", "pengeluaran harus minus")
	case kind == "income" && amount < 0:
		f.Add("amount", "pemasukan harus plus")
	}
}

func cleanNote(n *string) *string {
	if n == nil {
		return nil
	}
	v := strings.TrimSpace(*n)
	if v == "" {
		return nil
	}
	return &v
}

func (s *Service) CreateTransaction(ctx context.Context, p platform.Principal, in CreateTxnInput) (Txn, error) {
	f := httpx.Fields{}
	if in.Kind != "expense" && in.Kind != "income" {
		f.Add("kind", "harus expense atau income (pakai /transfers untuk transfer)")
	}
	checkAmountSign(f, in.Kind, in.Amount)
	today := s.today(p)
	if in.TxnDate.IsZero() {
		in.TxnDate = httpx.NewDate(today)
	} else if in.TxnDate.After(today) {
		f.Add("txn_date", "tidak boleh di masa depan")
	}
	if len(in.Splits) > 0 {
		in.CategoryID = &in.Splits[0].CategoryID
		if in.InstallmentCount > 0 {
			f.Add("splits", "belanja yang dicicil belum bisa dipecah kategorinya")
		}
	}
	var out Txn
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if err := s.checkRefs(ctx, q, p, f, in.AccountID, in.CategoryID, in.Kind, in.TagIDs); err != nil {
			return err
		}
		if err := checkSplits(ctx, q, p, f, in.Kind, in.Amount, in.Splits); err != nil {
			return err
		}
		if err := checkEvent(ctx, q, p, f, in.EventID, in.Kind); err != nil {
			return err
		}
		if err := checkCardInstalment(ctx, q, p, f, in.AccountID, in.Kind, in.Amount, in.split()); err != nil {
			return err
		}
		if in.TemplateID != nil {
			if _, err := q.GetTemplate(ctx, findb.GetTemplateParams{ID: *in.TemplateID, UserID: p.UserID}); dbx.IsNotFound(err) {
				f.Add("template_id", "template tidak ditemukan")
			} else if err != nil {
				return err
			}
		}
		if err := f.Err(); err != nil {
			return err
		}
		id, _ := uuid.NewV7()
		if _, err := q.CreateTransaction(ctx, findb.CreateTransactionParams{
			ID: id, UserID: p.UserID, AccountID: in.AccountID, TxnDate: in.TxnDate.Time, Amount: in.Amount,
			Kind: in.Kind, CategoryID: in.CategoryID, Note: cleanNote(in.Note), TemplateID: in.TemplateID, EventID: in.EventID,
		}); err != nil {
			return err
		}
		for _, tag := range uniq(in.TagIDs) {
			if err := q.AddTransactionTag(ctx, findb.AddTransactionTagParams{TransactionID: id, TagID: tag}); err != nil {
				return err
			}
		}
		if err := replaceSplits(ctx, q, id, in.Splits); err != nil {
			return err
		}
		if err := s.syncSalary(ctx, q, p, id, in.Kind, in.CategoryID, in.TxnDate.Time, false); err != nil {
			return err
		}
		if err := syncEventAllocation(ctx, q, p, id, in.EventID, in.AccountID, in.Amount, in.TxnDate.Time); err != nil {
			return err
		}
		if in.InstallmentCount > 0 {
			title, err := instalmentTitle(ctx, q, p, in.Note, in.CategoryID)
			if err != nil {
				return err
			}
			if err := syncCardInstalment(ctx, q, p, id, in.AccountID, in.TxnDate.Time, in.Amount, title, in.split()); err != nil {
				return err
			}
		}
		var err error
		out, err = getTxn(ctx, q, p.UserID, id)
		return err
	})
	return out, err
}

type UpdateTxnInput struct {
	AccountID  *uuid.UUID   `json:"account_id"`
	TxnDate    *httpx.Date  `json:"txn_date"`
	Amount     *int64       `json:"amount"`
	CategoryID *uuid.UUID   `json:"category_id"`
	Note       *string      `json:"note"`
	TagIDs     *[]uuid.UUID `json:"tag_ids"`
	EventID    OptionalID   `json:"event_id"` // null clears, left out keeps
	// InstallmentCount: left out keeps the split, 0 removes it.
	InstallmentCount   *int16        `json:"installment_count"`
	InstallmentMonthly *int64        `json:"installment_monthly"`
	InstallmentFee     *int64        `json:"installment_fee"`
	Splits             *[]SplitInput `json:"splits"` // left out keeps the parts, [] removes the split
}

func (in CreateTxnInput) split() CardSplit {
	return CardSplit{Count: in.InstallmentCount, Monthly: in.InstallmentMonthly, Fee: in.InstallmentFee}
}

// UpdateTransaction is a PATCH: fields left out keep their value.
func (s *Service) UpdateTransaction(ctx context.Context, p platform.Principal, id uuid.UUID, in UpdateTxnInput) (Txn, error) {
	var out Txn
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetTransaction(ctx, findb.GetTransactionParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Transaksi")
		}
		if err != nil {
			return err
		}
		if cur.Kind != "expense" && cur.Kind != "income" {
			return httpx.Conflict("Transfer, saldo awal, dan koreksi saldo tidak bisa diubah. Hapus lalu catat ulang.")
		}
		next := findb.UpdateTransactionParams{
			ID: id, UserID: p.UserID, AccountID: cur.AccountID, TxnDate: cur.TxnDate, Amount: cur.Amount,
			CategoryID: cur.CategoryID, MerchantID: cur.MerchantID, Note: cur.Note, EventID: cur.EventID,
		}
		if in.EventID.Set {
			next.EventID = in.EventID.Value
		}
		if in.AccountID != nil {
			next.AccountID = *in.AccountID
		}
		if in.TxnDate != nil && !in.TxnDate.IsZero() {
			next.TxnDate = in.TxnDate.Time
		}
		if in.Amount != nil {
			next.Amount = *in.Amount
		}
		if in.CategoryID != nil {
			next.CategoryID = in.CategoryID
		}
		if in.Splits != nil && len(*in.Splits) > 0 {
			next.CategoryID = &(*in.Splits)[0].CategoryID
		}
		if in.Note != nil {
			next.Note = cleanNote(in.Note)
		}
		f := httpx.Fields{}
		checkAmountSign(f, cur.Kind, next.Amount)
		if next.TxnDate.After(s.today(p)) {
			f.Add("txn_date", "tidak boleh di masa depan")
		}
		var tags []uuid.UUID
		if in.TagIDs != nil {
			tags = *in.TagIDs
		}
		if err := s.checkRefs(ctx, q, p, f, next.AccountID, next.CategoryID, cur.Kind, tags); err != nil {
			return err
		}
		if in.EventID.Set {
			if err := checkEvent(ctx, q, p, f, next.EventID, cur.Kind); err != nil {
				return err
			}
		}
		parts, err := q.CountSplits(ctx, id)
		if err != nil {
			return err
		}
		if in.Splits != nil {
			if err := checkSplits(ctx, q, p, f, cur.Kind, next.Amount, *in.Splits); err != nil {
				return err
			}
			parts = int32(len(*in.Splits))
		} else if parts > 0 && next.Amount != cur.Amount {
			f.Add("splits", "totalnya berubah, ubah juga pecahannya")
		}
		var split CardSplit
		plan, err := q.GetInstallmentForTxn(ctx, findb.GetInstallmentForTxnParams{OriginTxnID: &id, UserID: p.UserID})
		if err == nil {
			split = CardSplit{Count: plan.TotalCount, Monthly: plan.InstallmentAmount, Fee: plan.FeeAmount}
			if split.Monthly == -cur.Amount/int64(split.Count) {
				split.Monthly = 0 // interest-free stays interest-free when the amount changes
			}
		} else if !dbx.IsNotFound(err) {
			return err
		}
		hadSplit := split.Count > 0
		if in.InstallmentCount != nil {
			split.Count = *in.InstallmentCount
		}
		if in.InstallmentMonthly != nil {
			split.Monthly = *in.InstallmentMonthly
		}
		if in.InstallmentFee != nil {
			split.Fee = *in.InstallmentFee
		}
		if err := checkCardInstalment(ctx, q, p, f, next.AccountID, cur.Kind, next.Amount, split); err != nil {
			return err
		}
		if parts > 0 && split.Count > 0 {
			f.Add("splits", "belanja yang dicicil belum bisa dipecah kategorinya")
		}
		if err := f.Err(); err != nil {
			return err
		}
		if _, err := q.UpdateTransaction(ctx, next); err != nil {
			return err
		}
		if in.Splits != nil {
			if err := replaceSplits(ctx, q, id, *in.Splits); err != nil {
				return err
			}
		}
		if split.Count > 0 || hadSplit {
			title, err := instalmentTitle(ctx, q, p, next.Note, next.CategoryID)
			if err != nil {
				return err
			}
			if err := syncCardInstalment(ctx, q, p, id, next.AccountID, next.TxnDate, next.Amount, title, split); err != nil {
				return err
			}
		}
		if err := syncEventAllocation(ctx, q, p, id, next.EventID, next.AccountID, next.Amount, next.TxnDate); err != nil {
			return err
		}
		if err := s.syncSalary(ctx, q, p, id, cur.Kind, next.CategoryID, next.TxnDate, false); err != nil {
			return err
		}
		if in.TagIDs != nil {
			if err := q.ClearTransactionTags(ctx, id); err != nil {
				return err
			}
			for _, tag := range uniq(tags) {
				if err := q.AddTransactionTag(ctx, findb.AddTransactionTagParams{TransactionID: id, TagID: tag}); err != nil {
					return err
				}
			}
		}
		out, err = getTxn(ctx, q, p.UserID, id)
		return err
	})
	return out, err
}

// DeleteTransaction removes a row. A transfer leg takes its whole group (both legs and the fee) with it;
// deleting only the fee row leaves the transfer itself alone.
func (s *Service) DeleteTransaction(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	return dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetTransaction(ctx, findb.GetTransactionParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Transaksi")
		}
		if err != nil {
			return err
		}
		if cur.BillID != nil {
			if err := q.DeletePaymentsForTxn(ctx, findb.DeletePaymentsForTxnParams{UserID: p.UserID, TxnID: id, GroupID: cur.TransferGroupID}); err != nil {
				return err
			}
		}
		if cur.Kind == "transfer" && cur.TransferGroupID != nil {
			return q.DeleteTransactionGroup(ctx, findb.DeleteTransactionGroupParams{UserID: p.UserID, TransferGroupID: cur.TransferGroupID})
		}
		if err := s.syncSalary(ctx, q, p, id, cur.Kind, cur.CategoryID, cur.TxnDate, true); err != nil {
			return err
		}
		return q.DeleteTransaction(ctx, findb.DeleteTransactionParams{ID: id, UserID: p.UserID})
	})
}

type TransferInput struct {
	FromAccountID uuid.UUID  `json:"from_account_id"`
	ToAccountID   uuid.UUID  `json:"to_account_id"`
	Amount        int64      `json:"amount"` // positive: how much arrives
	Fee           int64      `json:"fee"`    // admin fee charged to the source account
	TxnDate       httpx.Date `json:"txn_date"`
	Note          *string    `json:"note"`
}

// CreateTransfer writes two legs (and a fee row) that share one transfer_group_id.
func (s *Service) CreateTransfer(ctx context.Context, p platform.Principal, in TransferInput) (Txn, error) {
	f := httpx.Fields{}
	if in.Amount <= 0 {
		f.Add("amount", "harus lebih dari 0")
	}
	if in.Fee < 0 {
		f.Add("fee", "tidak boleh minus")
	}
	if in.FromAccountID == in.ToAccountID {
		f.Add("to_account_id", "akun tujuan harus beda")
	}
	today := s.today(p)
	if in.TxnDate.IsZero() {
		in.TxnDate = httpx.NewDate(today)
	} else if in.TxnDate.After(today) {
		f.Add("txn_date", "tidak boleh di masa depan")
	}
	var out Txn
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		for field, id := range map[string]uuid.UUID{"from_account_id": in.FromAccountID, "to_account_id": in.ToAccountID} {
			acc, err := q.GetAccount(ctx, findb.GetAccountParams{ID: id, UserID: p.UserID})
			switch {
			case dbx.IsNotFound(err):
				f.Add(field, "akun tidak ditemukan")
			case err != nil:
				return err
			case acc.ArchivedAt != nil:
				f.Add(field, "akun sudah diarsip")
			}
		}
		if err := f.Err(); err != nil {
			return err
		}
		group, _ := uuid.NewV7()
		note := cleanNote(in.Note)
		outID, _ := uuid.NewV7()
		inID, _ := uuid.NewV7()
		legs := []findb.CreateTransactionParams{
			{ID: outID, UserID: p.UserID, AccountID: in.FromAccountID, TxnDate: in.TxnDate.Time, Amount: -in.Amount, Kind: "transfer", Note: note, TransferGroupID: &group},
			{ID: inID, UserID: p.UserID, AccountID: in.ToAccountID, TxnDate: in.TxnDate.Time, Amount: in.Amount, Kind: "transfer", Note: note, TransferGroupID: &group},
		}
		if in.Fee > 0 {
			cat, err := q.GetCategoryBySystemKey(ctx, findb.GetCategoryBySystemKeyParams{UserID: p.UserID, SystemKey: ptr(keyAdminFee)})
			if err != nil {
				return err
			}
			feeID, _ := uuid.NewV7()
			legs = append(legs, findb.CreateTransactionParams{
				ID: feeID, UserID: p.UserID, AccountID: in.FromAccountID, TxnDate: in.TxnDate.Time, Amount: -in.Fee,
				Kind: "expense", CategoryID: &cat.ID, Note: ptr(httpx.T(ctx, "Biaya admin transfer")), TransferGroupID: &group,
			})
		}
		for _, leg := range legs {
			if _, err := q.CreateTransaction(ctx, leg); err != nil {
				return err
			}
		}
		var err error
		out, err = getTxn(ctx, q, p.UserID, inID)
		return err
	})
	return out, err
}

// OptionalID tells a JSON null apart from a field that was left out, for PATCH.
type OptionalID struct {
	Set   bool
	Value *uuid.UUID
}

func (o *OptionalID) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.Value = nil
		return nil
	}
	var id uuid.UUID
	if err := json.Unmarshal(b, &id); err != nil {
		return err
	}
	o.Value = &id
	return nil
}

func checkEvent(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, id *uuid.UUID, kind string) error {
	if id == nil {
		return nil
	}
	if kind != "expense" {
		f.Add("event_id", "cuma pengeluaran yang bisa masuk Acara")
		return nil
	}
	if _, err := q.GetEvent(ctx, findb.GetEventParams{ID: *id, UserID: p.UserID}); dbx.IsNotFound(err) {
		f.Add("event_id", "acara tidak ditemukan")
	} else if err != nil {
		return err
	}
	return nil
}
