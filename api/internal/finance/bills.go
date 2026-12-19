package finance

import (
	"context"
	"sort"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// overdueLookback is how far back an unpaid bill still shows as overdue and still counts in T.
const overdueLookback = 45

type Bill struct {
	ID               uuid.UUID   `json:"id"`
	Name             string      `json:"name"`
	Kind             string      `json:"kind"`
	Amount           *int64      `json:"amount"`
	Frequency        string      `json:"frequency"`
	DueDay           int16       `json:"due_day"`
	DueMonth         *int16      `json:"due_month"`
	PayFromAccountID *uuid.UUID  `json:"pay_from_account_id"`
	CategoryID       *uuid.UUID  `json:"category_id"`
	CardAccountID    *uuid.UUID  `json:"card_account_id"`
	InstallmentID    *uuid.UUID  `json:"installment_id"`
	StartsOn         httpx.Date  `json:"starts_on"`
	EndsOn           *httpx.Date `json:"ends_on"`
	Archived         bool        `json:"archived"`
}

func toBill(b findb.FinanceBill) Bill {
	out := Bill{
		ID: b.ID, Name: b.Name, Kind: b.Kind, Amount: b.Amount, Frequency: b.Frequency, DueDay: b.DueDay,
		DueMonth: b.DueMonth, PayFromAccountID: b.PayFromAccountID, CategoryID: b.CategoryID,
		CardAccountID: b.CardAccountID, InstallmentID: b.InstallmentID, StartsOn: httpx.NewDate(b.StartsOn),
		Archived: b.ArchivedAt != nil,
	}
	if b.EndsOn != nil {
		e := httpx.NewDate(*b.EndsOn)
		out.EndsOn = &e
	}
	return out
}

func ruleOf(b findb.FinanceBill) BillRule {
	r := BillRule{Frequency: b.Frequency, DueDay: int(b.DueDay), StartsOn: b.StartsOn, EndsOn: b.EndsOn}
	if b.DueMonth != nil {
		r.DueMonth = int(*b.DueMonth)
	}
	return r
}

type Installment struct {
	ID                uuid.UUID   `json:"id"`
	BillID            *uuid.UUID  `json:"bill_id"`
	AccountID         uuid.UUID   `json:"account_id"`
	Title             string      `json:"title"`
	Principal         int64       `json:"principal"`
	InstallmentAmount int64       `json:"installment_amount"`
	TotalCount        int         `json:"total_count"`
	PaidCount         int         `json:"paid_count"`
	PrincipalLeft     int64       `json:"principal_left"`
	NextDue           *httpx.Date `json:"next_due"`
	LastDue           httpx.Date  `json:"last_due"`
	Closed            bool        `json:"closed"`
	OriginTxnID       *uuid.UUID  `json:"origin_txn_id"` // a card purchase the bank splits; the statement carries it
}

// Occurrence is one due date of a bill, with whether it has been paid.
type Occurrence struct {
	BillID        uuid.UUID   `json:"bill_id"`
	Name          string      `json:"name"`
	Kind          string      `json:"kind"`
	DueDate       httpx.Date  `json:"due_date"`
	Amount        int64       `json:"amount"`
	Estimate      bool        `json:"estimate"` // a card statement that has not closed yet
	Status        string      `json:"status"`   // due, overdue, paid, skipped
	PaidOn        *httpx.Date `json:"paid_on"`
	PaidAmount    int64       `json:"paid_amount"`
	TransactionID *uuid.UUID  `json:"transaction_id"`
	AccountID     *uuid.UUID  `json:"account_id"`
	CardAccountID *uuid.UUID  `json:"card_account_id"`
	InstallmentNo int         `json:"installment_no,omitempty"`
	InstallmentOf int         `json:"installment_of,omitempty"`
	BeforePayday  bool        `json:"before_payday"`
}

func monthsBetween(a, b time.Time) int {
	return (b.Year()-a.Year())*12 + int(b.Month()) - int(a.Month())
}

// billBook is every bill, payment and instalment of a user, loaded once per request.
type billBook struct {
	bills        []findb.FinanceBill
	payments     map[uuid.UUID]map[time.Time]findb.FinanceBillPayment
	installments map[uuid.UUID]findb.FinanceInstallment
	accounts     map[uuid.UUID]findb.ListAccountsWithBalanceRow
}

func (s *Service) loadBills(ctx context.Context, q *findb.Queries, p platform.Principal, includeArchived bool) (billBook, error) {
	bills, err := q.ListBills(ctx, findb.ListBillsParams{UserID: p.UserID, IncludeArchived: includeArchived})
	if err != nil {
		return billBook{}, err
	}
	pays, err := q.ListPayments(ctx, p.UserID)
	if err != nil {
		return billBook{}, err
	}
	insts, err := q.ListInstallments(ctx, p.UserID)
	if err != nil {
		return billBook{}, err
	}
	accs, err := q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID, IncludeArchived: true})
	if err != nil {
		return billBook{}, err
	}
	bk := billBook{bills: bills, payments: map[uuid.UUID]map[time.Time]findb.FinanceBillPayment{},
		installments: map[uuid.UUID]findb.FinanceInstallment{}, accounts: map[uuid.UUID]findb.ListAccountsWithBalanceRow{}}
	for _, py := range pays {
		if bk.payments[py.BillID] == nil {
			bk.payments[py.BillID] = map[time.Time]findb.FinanceBillPayment{}
		}
		bk.payments[py.BillID][py.DueDate] = py
	}
	for _, in := range insts {
		bk.installments[in.ID] = in
	}
	for _, a := range accs {
		bk.accounts[a.ID] = a
	}
	return bk, nil
}

// expectedAmount is what an occurrence asks for. A card bill sums the charges of its statement.
func (s *Service) expectedAmount(ctx context.Context, q *findb.Queries, p platform.Principal, bk billBook, b findb.FinanceBill, due, today time.Time) (int64, bool, error) {
	if b.Kind != "card_statement" {
		if b.Amount == nil {
			return 0, false, nil
		}
		return *b.Amount, false, nil
	}
	card := bk.accounts[*b.CardAccountID]
	day := int(b.DueDay)
	if card.StatementDay != nil {
		day = int(*card.StatementDay)
	}
	from, to := StatementFor(due, day)
	amt, err := q.CardCharges(ctx, findb.CardChargesParams{UserID: p.UserID, AccountID: card.ID, FromDate: from, ToDate: to})
	return max(amt, 0), to.After(today) || to.Equal(today), err
}

func (s *Service) occurrences(ctx context.Context, q *findb.Queries, p platform.Principal, bk billBook, from, to, today, payday time.Time) ([]Occurrence, error) {
	out := []Occurrence{}
	for _, b := range bk.bills {
		if b.ArchivedAt != nil {
			continue
		}
		for _, due := range DueDates(ruleOf(b), from, to) {
			o := Occurrence{
				BillID: b.ID, Name: b.Name, Kind: b.Kind, DueDate: httpx.NewDate(due), AccountID: b.PayFromAccountID,
				CardAccountID: b.CardAccountID, BeforePayday: due.Before(payday),
			}
			amt, est, err := s.expectedAmount(ctx, q, p, bk, b, due, today)
			if err != nil {
				return nil, err
			}
			o.Amount, o.Estimate = amt, est
			if b.Kind == "card_statement" && !est && amt == 0 {
				continue // a closed statement with nothing on it asks for nothing
			}
			if b.InstallmentID != nil {
				in := bk.installments[*b.InstallmentID]
				o.InstallmentNo = monthsBetween(in.FirstDueDate, due) + 1
				o.InstallmentOf = int(in.TotalCount)
			}
			if py, ok := bk.payments[b.ID][due]; ok {
				o.Status = py.Status
				pd := httpx.NewDate(py.PaidOn)
				o.PaidOn, o.PaidAmount, o.TransactionID = &pd, py.Amount, py.TransactionID
			} else if due.Before(today) {
				o.Status = "overdue"
			} else {
				o.Status = "due"
			}
			if o.Status == "overdue" && due.Before(from) {
				continue
			}
			out = append(out, o)
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].DueDate.Before(out[j].DueDate.Time) })
	return out, nil
}

// unpaidBeforePayday is T in safe-to-spend: unpaid bills due before the next payday, overdue ones
// included, plus bills paid today, because S is the balance at the start of today.
func unpaidBeforePayday(occ []Occurrence, payday, today time.Time) int64 {
	var t int64
	for _, o := range occ {
		switch {
		case (o.Status == "due" || o.Status == "overdue") && o.DueDate.Before(payday):
			t += o.Amount
		case o.Status == "paid" && o.PaidOn != nil && o.PaidOn.Equal(today):
			t += o.PaidAmount
		}
	}
	return t
}

func (s *Service) billsReserve(ctx context.Context, q *findb.Queries, p platform.Principal, rp resolvedPeriod, today time.Time) (int64, error) {
	bk, err := s.loadBills(ctx, q, p, false)
	if err != nil || len(bk.bills) == 0 {
		return 0, err
	}
	payday := rp.End.AddDate(0, 0, 1)
	occ, err := s.occurrences(ctx, q, p, bk, today.AddDate(0, 0, -overdueLookback), rp.End, today, payday)
	if err != nil {
		return 0, err
	}
	return unpaidBeforePayday(occ, payday, today), nil
}

func installmentView(in findb.FinanceInstallment, bill *findb.FinanceBill, paid int) Installment {
	total := int(in.TotalCount)
	paid = min(paid, total)
	left := in.Principal
	for n := 1; n <= paid; n++ {
		pokok, _ := InstallmentSplit(in.Principal, in.InstallmentAmount, total, n)
		left -= pokok
	}
	v := Installment{
		ID: in.ID, AccountID: in.AccountID, Title: in.Title, Principal: in.Principal, InstallmentAmount: in.InstallmentAmount,
		TotalCount: total, PaidCount: paid, PrincipalLeft: max(left, 0),
		LastDue: httpx.NewDate(in.FirstDueDate.AddDate(0, total-1, 0)), Closed: in.ClosedAt != nil || paid >= total,
		OriginTxnID: in.OriginTxnID,
	}
	if bill != nil {
		v.BillID = &bill.ID
	}
	if paid < total {
		nd := httpx.NewDate(dueIn(in.FirstDueDate.Year(), in.FirstDueDate.Month()+time.Month(paid), in.FirstDueDate.Day()))
		v.NextDue = &nd
	}
	return v
}

func (bk billBook) installmentViews(today time.Time) []Installment {
	out := []Installment{}
	billFor := map[uuid.UUID]*findb.FinanceBill{}
	for i := range bk.bills {
		if bk.bills[i].InstallmentID != nil {
			billFor[*bk.bills[i].InstallmentID] = &bk.bills[i]
		}
	}
	for _, in := range bk.installments {
		paid := int(in.PaidCountAtStart)
		if in.OriginTxnID != nil && billFor[in.ID] == nil {
			paid = BilledSlices(in.FirstDueDate, int(in.TotalCount), today)
		}
		if b := billFor[in.ID]; b != nil {
			for _, py := range bk.payments[b.ID] {
				if py.Status == "paid" {
					paid++
				}
			}
		}
		out = append(out, installmentView(in, billFor[in.ID], paid))
	}
	sort.Slice(out, func(i, j int) bool { return out[i].LastDue.Before(out[j].LastDue.Time) })
	return out
}

type BillsView struct {
	Today        httpx.Date    `json:"today"`
	Period       PeriodView    `json:"period"`
	NextPayday   httpx.Date    `json:"next_payday"`
	DueBefore    int64         `json:"due_before_payday"` // unpaid only; safe-to-spend also counts bills paid today
	Occurrences  []Occurrence  `json:"occurrences"`
	Bills        []Bill        `json:"bills"`
	Installments []Installment `json:"installments"`
}

// Bills is the Tagihan screen: what falls due from recent overdue ones through the next period.
func (s *Service) Bills(ctx context.Context, p platform.Principal) (BillsView, error) {
	per, err := s.PeriodAt(ctx, p, nil)
	if err != nil {
		return BillsView{}, err
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return BillsView{}, err
	}
	today := s.today(p)
	next, err := s.resolvePeriod(ctx, s.q, p, cal, per.End.AddDate(0, 0, 1))
	if err != nil {
		return BillsView{}, err
	}
	bk, err := s.loadBills(ctx, s.q, p, false)
	if err != nil {
		return BillsView{}, err
	}
	payday := per.End.AddDate(0, 0, 1)
	occ, err := s.occurrences(ctx, s.q, p, bk, today.AddDate(0, 0, -overdueLookback), next.End, today, payday)
	if err != nil {
		return BillsView{}, err
	}
	v := BillsView{
		Today: httpx.NewDate(today), Period: per, NextPayday: httpx.NewDate(payday),
		Occurrences: []Occurrence{}, Bills: []Bill{},
		Installments: bk.installmentViews(today),
	}
	// Paid ones from before this period are history, not news.
	for _, o := range occ {
		if (o.Status == "due" || o.Status == "overdue") && o.DueDate.Before(payday) {
			v.DueBefore += o.Amount
		}
		if (o.Status == "paid" || o.Status == "skipped") && o.DueDate.Before(per.Start.Time) {
			continue
		}
		v.Occurrences = append(v.Occurrences, o)
	}
	for _, b := range bk.bills {
		v.Bills = append(v.Bills, toBill(b))
	}
	return v, nil
}

type BillInput struct {
	Name             string      `json:"name"`
	Kind             string      `json:"kind"`
	Amount           *int64      `json:"amount"`
	Frequency        string      `json:"frequency"`
	DueDay           int16       `json:"due_day"`
	DueMonth         *int16      `json:"due_month"`
	PayFromAccountID *uuid.UUID  `json:"pay_from_account_id"`
	CategoryID       *uuid.UUID  `json:"category_id"`
	CardAccountID    *uuid.UUID  `json:"card_account_id"`
	StatementDay     *int16      `json:"statement_day"`
	StartsOn         *httpx.Date `json:"starts_on"`
	EndsOn           *httpx.Date `json:"ends_on"`
}

func (s *Service) checkAccount(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, field string, id *uuid.UUID) (findb.FinanceAccount, error) {
	if id == nil {
		return findb.FinanceAccount{}, nil
	}
	a, err := q.GetAccount(ctx, findb.GetAccountParams{ID: *id, UserID: p.UserID})
	switch {
	case dbx.IsNotFound(err):
		f.Add(field, "akun tidak ditemukan")
	case err != nil:
		return a, err
	case a.ArchivedAt != nil:
		f.Add(field, "akun sudah diarsip")
	}
	return a, nil
}

// CreateBill adds a fixed bill (kost, internet, langganan) or a credit card statement bill.
// Instalments are created through CreateInstallment, which makes their bill too.
func (s *Service) CreateBill(ctx context.Context, p platform.Principal, in BillInput) (Bill, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	if in.Frequency == "" {
		in.Frequency = "monthly"
	}
	switch in.Kind {
	case "fixed":
		if in.Amount == nil || *in.Amount <= 0 {
			f.Add("amount", "harus lebih dari 0")
		}
	case "card_statement":
		in.Amount = nil
		in.Frequency = "monthly"
		if in.CardAccountID == nil {
			f.Add("card_account_id", "pilih kartu kreditnya")
		}
	default:
		f.Add("kind", "harus fixed atau card_statement")
	}
	if in.Frequency != "monthly" && in.Frequency != "yearly" {
		f.Add("frequency", "harus monthly atau yearly")
	}
	if in.DueDay < 1 || in.DueDay > 31 {
		f.Add("due_day", "harus 1-31")
	}
	if in.Frequency == "yearly" && (in.DueMonth == nil || *in.DueMonth < 1 || *in.DueMonth > 12) {
		f.Add("due_month", "pilih bulannya")
	}
	if in.Frequency == "monthly" {
		in.DueMonth = nil
	}
	if !validDay(in.StatementDay) {
		f.Add("statement_day", "harus 1-31")
	}
	today := s.today(p)
	starts := today
	if in.StartsOn != nil && !in.StartsOn.IsZero() {
		starts = in.StartsOn.Time
	}
	var ends *time.Time
	if in.EndsOn != nil && !in.EndsOn.IsZero() {
		ends = &in.EndsOn.Time
	}
	var out Bill
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if _, err := s.checkAccount(ctx, q, p, f, "pay_from_account_id", in.PayFromAccountID); err != nil {
			return err
		}
		card, err := s.checkAccount(ctx, q, p, f, "card_account_id", in.CardAccountID)
		if err != nil {
			return err
		}
		if in.Kind == "card_statement" && in.CardAccountID != nil && card.ID != uuid.Nil && card.Kind != "credit_card" && card.Kind != "paylater" {
			f.Add("card_account_id", "harus akun kartu kredit atau paylater")
		}
		if in.Kind == "card_statement" && card.ID != uuid.Nil && card.StatementDay == nil && in.StatementDay == nil {
			f.Add("statement_day", "isi tanggal cetak tagihan kartunya")
		}
		if in.CategoryID != nil {
			c, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: *in.CategoryID, UserID: p.UserID})
			switch {
			case dbx.IsNotFound(err):
				f.Add("category_id", "kategori tidak ditemukan")
			case err != nil:
				return err
			case c.Kind != "expense":
				f.Add("category_id", "harus kategori pengeluaran")
			}
		}
		if err := f.Err(); err != nil {
			return err
		}
		if in.Kind == "card_statement" && in.StatementDay != nil {
			if _, err := q.UpdateAccount(ctx, findb.UpdateAccountParams{ID: card.ID, UserID: p.UserID, StatementDay: in.StatementDay, DueDay: &in.DueDay}); err != nil {
				return err
			}
		}
		id, _ := uuid.NewV7()
		b, err := q.CreateBill(ctx, findb.CreateBillParams{
			ID: id, UserID: p.UserID, Name: name, Kind: in.Kind, Amount: in.Amount, Frequency: in.Frequency,
			DueDay: in.DueDay, DueMonth: in.DueMonth, PayFromAccountID: in.PayFromAccountID, CategoryID: in.CategoryID,
			CardAccountID: in.CardAccountID, StartsOn: starts, EndsOn: ends,
		})
		out = toBill(b)
		return err
	})
	return out, err
}

type UpdateBillInput struct {
	Name             *string    `json:"name"`
	Amount           *int64     `json:"amount"`
	DueDay           *int16     `json:"due_day"`
	DueMonth         *int16     `json:"due_month"`
	PayFromAccountID *uuid.UUID `json:"pay_from_account_id"`
	CategoryID       *uuid.UUID `json:"category_id"`
	Archived         *bool      `json:"archived"`
}

func (s *Service) UpdateBill(ctx context.Context, p platform.Principal, id uuid.UUID, in UpdateBillInput) (Bill, error) {
	f := httpx.Fields{}
	if in.Name != nil {
		n := cleanName(f, "name", *in.Name)
		in.Name = &n
	}
	if in.Amount != nil && *in.Amount <= 0 {
		f.Add("amount", "harus lebih dari 0")
	}
	if !validDay(in.DueDay) {
		f.Add("due_day", "harus 1-31")
	}
	var out Bill
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetBill(ctx, findb.GetBillParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Tagihan")
		}
		if err != nil {
			return err
		}
		if cur.Kind == "card_statement" {
			in.Amount = nil
		}
		if _, err := s.checkAccount(ctx, q, p, f, "pay_from_account_id", in.PayFromAccountID); err != nil {
			return err
		}
		if err := f.Err(); err != nil {
			return err
		}
		b, err := q.UpdateBill(ctx, findb.UpdateBillParams{
			ID: id, UserID: p.UserID, Name: in.Name, Amount: in.Amount, DueDay: in.DueDay, DueMonth: in.DueMonth,
			PayFromAccountID: in.PayFromAccountID, CategoryID: in.CategoryID, Archived: in.Archived,
		})
		out = toBill(b)
		return err
	})
	return out, err
}

type InstallmentInput struct {
	AccountID         uuid.UUID  `json:"account_id"`
	Title             string     `json:"title"`
	Principal         int64      `json:"principal"`
	InstallmentAmount int64      `json:"installment_amount"`
	TotalCount        int16      `json:"total_count"`
	PaidCount         int16      `json:"paid_count"`
	NextDueDate       httpx.Date `json:"next_due_date"`
	PayFromAccountID  *uuid.UUID `json:"pay_from_account_id"`
}

// CreateInstallment records a loan or paylater instalment plan and the monthly bill that pays it.
// NextDueDate is the next unpaid one; paid_count says how many were paid before using the app.
func (s *Service) CreateInstallment(ctx context.Context, p platform.Principal, in InstallmentInput) (Installment, error) {
	f := httpx.Fields{}
	title := cleanName(f, "title", in.Title)
	if in.Principal <= 0 {
		f.Add("principal", "harus lebih dari 0")
	}
	if in.InstallmentAmount <= 0 {
		f.Add("installment_amount", "harus lebih dari 0")
	}
	if in.TotalCount < 1 || in.TotalCount > 360 {
		f.Add("total_count", "harus 1-360")
	}
	if in.PaidCount < 0 || in.PaidCount >= in.TotalCount {
		f.Add("paid_count", "harus kurang dari jumlah cicilan")
	}
	if in.NextDueDate.IsZero() {
		f.Add("next_due_date", "wajib diisi")
	}
	var out Installment
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		acc, err := s.checkAccount(ctx, q, p, f, "account_id", &in.AccountID)
		if err != nil {
			return err
		}
		if acc.ID != uuid.Nil && !isLiabilityKind(acc.Kind) {
			f.Add("account_id", "harus akun utang (pinjaman, paylater, atau kartu kredit)")
		}
		if _, err := s.checkAccount(ctx, q, p, f, "pay_from_account_id", in.PayFromAccountID); err != nil {
			return err
		}
		if err := f.Err(); err != nil {
			return err
		}
		next := in.NextDueDate.Time
		first := dueIn(next.Year(), next.Month()-time.Month(in.PaidCount), next.Day())
		last := dueIn(first.Year(), first.Month()+time.Month(in.TotalCount-1), first.Day())
		id, _ := uuid.NewV7()
		inst, err := q.CreateInstallment(ctx, findb.CreateInstallmentParams{
			ID: id, UserID: p.UserID, AccountID: in.AccountID, Title: title, Principal: in.Principal,
			InstallmentAmount: in.InstallmentAmount, TotalCount: in.TotalCount, PaidCountAtStart: in.PaidCount,
			FirstDueDate: first,
		})
		if err != nil {
			return err
		}
		interest, err := q.GetCategoryBySystemKey(ctx, findb.GetCategoryBySystemKeyParams{UserID: p.UserID, SystemKey: ptr(keyInterest)})
		if err != nil {
			return err
		}
		billID, _ := uuid.NewV7()
		b, err := q.CreateBill(ctx, findb.CreateBillParams{
			ID: billID, UserID: p.UserID, Name: title, Kind: "installment", Amount: &in.InstallmentAmount, Frequency: "monthly",
			DueDay: int16(next.Day()), PayFromAccountID: in.PayFromAccountID, CategoryID: &interest.ID,
			InstallmentID: &inst.ID, StartsOn: next, EndsOn: &last,
		})
		if err != nil {
			return err
		}
		out = installmentView(inst, &b, int(in.PaidCount))
		return nil
	})
	return out, err
}

type PayInput struct {
	DueDate   httpx.Date  `json:"due_date"`
	AccountID uuid.UUID   `json:"account_id"`
	Amount    int64       `json:"amount"`
	TxnDate   *httpx.Date `json:"txn_date"`
}

// PayBill records the money leaving for one due date and marks it paid, in one transaction:
// a fixed bill is an expense, a card statement is a transfer into the card, and an instalment is a
// transfer of the principal into the loan plus an interest expense.
func (s *Service) PayBill(ctx context.Context, p platform.Principal, billID uuid.UUID, in PayInput) error {
	f := httpx.Fields{}
	if in.Amount <= 0 {
		f.Add("amount", "harus lebih dari 0")
	}
	today := s.today(p)
	paidOn := today
	if in.TxnDate != nil && !in.TxnDate.IsZero() {
		paidOn = in.TxnDate.Time
	}
	if paidOn.After(today) {
		f.Add("txn_date", "tidak boleh di masa depan")
	}
	return dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		b, err := q.GetBill(ctx, findb.GetBillParams{ID: billID, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Tagihan")
		}
		if err != nil {
			return err
		}
		if err := s.checkDue(ctx, q, p, b, in.DueDate.Time); err != nil {
			return err
		}
		acc, err := s.checkAccount(ctx, q, p, f, "account_id", &in.AccountID)
		if err != nil {
			return err
		}
		if b.CardAccountID != nil && acc.ID == *b.CardAccountID {
			f.Add("account_id", "bayar dari akun lain, bukan dari kartunya sendiri")
		}
		if err := f.Err(); err != nil {
			return err
		}
		note := ptr(httpx.T(ctx, "Bayar "+b.Name))
		mainID, _ := uuid.NewV7()
		group, _ := uuid.NewV7()
		var rows []findb.CreateTransactionParams
		switch b.Kind {
		case "fixed":
			rows = append(rows, findb.CreateTransactionParams{
				ID: mainID, UserID: p.UserID, AccountID: in.AccountID, TxnDate: paidOn, Amount: -in.Amount,
				Kind: "expense", CategoryID: b.CategoryID, Note: note, BillID: &b.ID,
			})
		case "card_statement":
			inID, _ := uuid.NewV7()
			rows = append(rows,
				findb.CreateTransactionParams{ID: mainID, UserID: p.UserID, AccountID: in.AccountID, TxnDate: paidOn, Amount: -in.Amount, Kind: "transfer", Note: note, TransferGroupID: &group, BillID: &b.ID},
				findb.CreateTransactionParams{ID: inID, UserID: p.UserID, AccountID: *b.CardAccountID, TxnDate: paidOn, Amount: in.Amount, Kind: "transfer", Note: note, TransferGroupID: &group, BillID: &b.ID},
			)
		case "installment":
			inst, err := q.GetInstallment(ctx, findb.GetInstallmentParams{ID: *b.InstallmentID, UserID: p.UserID})
			if err != nil {
				return err
			}
			n := monthsBetween(inst.FirstDueDate, in.DueDate.Time) + 1
			pokok, bunga := InstallmentSplit(inst.Principal, in.Amount, int(inst.TotalCount), n)
			inID, _ := uuid.NewV7()
			rows = append(rows,
				findb.CreateTransactionParams{ID: mainID, UserID: p.UserID, AccountID: in.AccountID, TxnDate: paidOn, Amount: -pokok, Kind: "transfer", Note: note, TransferGroupID: &group, BillID: &b.ID},
				findb.CreateTransactionParams{ID: inID, UserID: p.UserID, AccountID: inst.AccountID, TxnDate: paidOn, Amount: pokok, Kind: "transfer", Note: note, TransferGroupID: &group, BillID: &b.ID},
			)
			if bunga > 0 {
				feeID, _ := uuid.NewV7()
				rows = append(rows, findb.CreateTransactionParams{
					ID: feeID, UserID: p.UserID, AccountID: in.AccountID, TxnDate: paidOn, Amount: -bunga, Kind: "expense",
					CategoryID: b.CategoryID, Note: ptr(httpx.T(ctx, "Bunga "+b.Name)), TransferGroupID: &group, BillID: &b.ID,
				})
			}
		}
		for _, r := range rows {
			if _, err := q.CreateTransaction(ctx, r); err != nil {
				return err
			}
		}
		return q.CreatePayment(ctx, findb.CreatePaymentParams{
			BillID: b.ID, DueDate: in.DueDate.Time, TransactionID: &mainID, Amount: in.Amount, Status: "paid", PaidOn: paidOn,
		})
	})
}

// checkDue makes sure the date is one of the bill's due dates and is still open.
func (s *Service) checkDue(ctx context.Context, q *findb.Queries, p platform.Principal, b findb.FinanceBill, due time.Time) error {
	if len(DueDates(ruleOf(b), due, due)) == 0 {
		return httpx.Validation(map[string]string{"due_date": "bukan tanggal jatuh tempo tagihan ini"})
	}
	_, err := q.GetPayment(ctx, findb.GetPaymentParams{BillID: b.ID, DueDate: due, UserID: p.UserID})
	if err == nil {
		return httpx.Conflict("Tagihan tanggal ini sudah ditandai. Batalkan dulu kalau mau mengubahnya.")
	}
	if !dbx.IsNotFound(err) {
		return err
	}
	return nil
}

// SkipBill marks a due date as not needing payment (a month off, a waived fee).
func (s *Service) SkipBill(ctx context.Context, p platform.Principal, billID uuid.UUID, due time.Time) error {
	return dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		b, err := q.GetBill(ctx, findb.GetBillParams{ID: billID, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Tagihan")
		}
		if err != nil {
			return err
		}
		if err := s.checkDue(ctx, q, p, b, due); err != nil {
			return err
		}
		return q.CreatePayment(ctx, findb.CreatePaymentParams{BillID: b.ID, DueDate: due, Status: "skipped", PaidOn: s.today(p)})
	})
}

// UndoPayment reopens a due date and deletes the transactions the payment created.
func (s *Service) UndoPayment(ctx context.Context, p platform.Principal, billID uuid.UUID, due time.Time) error {
	return dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		py, err := q.GetPayment(ctx, findb.GetPaymentParams{BillID: billID, DueDate: due, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Pembayaran")
		}
		if err != nil {
			return err
		}
		if err := q.DeletePayment(ctx, findb.DeletePaymentParams{BillID: billID, DueDate: due}); err != nil {
			return err
		}
		if py.TransactionID == nil {
			return nil
		}
		t, err := q.GetTransaction(ctx, findb.GetTransactionParams{ID: *py.TransactionID, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return nil
		}
		if err != nil {
			return err
		}
		return q.DeleteTransactionsByBillPayment(ctx, findb.DeleteTransactionsByBillPaymentParams{UserID: p.UserID, TxnID: t.ID, GroupID: t.TransferGroupID})
	})
}
