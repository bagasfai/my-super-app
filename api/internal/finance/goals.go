package finance

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type Goal struct {
	ID            uuid.UUID   `json:"id"`
	Name          string      `json:"name"`
	TargetAmount  int64       `json:"target_amount"`
	TargetDate    *httpx.Date `json:"target_date"`
	AccountID     uuid.UUID   `json:"account_id"`
	AccountName   string      `json:"account_name"`
	PerPeriod     int64       `json:"per_period"`
	Color         *string     `json:"color"`
	Archived      bool        `json:"archived"`
	Saved         int64       `json:"saved"`
	MovedInPeriod int64       `json:"moved_in_period"`
	DueThisPeriod int64       `json:"due_this_period"` // planned but not moved yet: part of A
	Suggested     int64       `json:"suggested_per_period"`
	Reached       bool        `json:"reached"`
}

// SavingsAccount is an account that holds goals: what is in it, what goals have claimed, what is free.
type SavingsAccount struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Balance   int64     `json:"balance"`
	Allocated int64     `json:"allocated"`
	Free      int64     `json:"free"`
}

type GoalsView struct {
	Today          httpx.Date       `json:"today"`
	Period         PeriodView       `json:"period"`
	PlannedSavings int64            `json:"planned_savings"`
	Goals          []Goal           `json:"goals"`
	Accounts       []SavingsAccount `json:"accounts"`
}

// goalBook loads every goal with its totals for the period that contains today.
func (s *Service) goalBook(ctx context.Context, q *findb.Queries, p platform.Principal, per Period) ([]Goal, int64, error) {
	rows, err := q.ListGoals(ctx, findb.ListGoalsParams{UserID: p.UserID, FromDate: per.Start, ToDate: per.End})
	if err != nil {
		return nil, 0, err
	}
	accs, err := q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID})
	if err != nil {
		return nil, 0, err
	}
	names := map[uuid.UUID]string{}
	for _, a := range accs {
		names[a.ID] = a.Name
	}
	today := s.today(p)
	out := make([]Goal, 0, len(rows))
	var planned int64
	for _, r := range rows {
		g := Goal{
			ID: r.ID, Name: r.Name, TargetAmount: r.TargetAmount, AccountID: r.AccountID, AccountName: names[r.AccountID],
			PerPeriod: r.PerPeriod, Color: r.Color, Archived: r.ArchivedAt != nil, Saved: r.Saved, MovedInPeriod: r.MovedInPeriod,
			Reached: r.Saved >= r.TargetAmount,
		}
		if r.TargetDate != nil {
			d := httpx.NewDate(*r.TargetDate)
			g.TargetDate = &d
		}
		if !g.Archived {
			g.DueThisPeriod = GoalDue(r.TargetAmount, r.Saved, r.PerPeriod, r.MovedInPeriod)
			g.Suggested = SuggestPerPeriod(r.TargetAmount, r.Saved, today, r.TargetDate)
			planned += g.DueThisPeriod
		}
		out = append(out, g)
	}
	return out, planned, nil
}

// plannedSavings is A in Aman dipakai.
func (s *Service) plannedSavings(ctx context.Context, q *findb.Queries, p platform.Principal, per Period) (int64, error) {
	_, planned, err := s.goalBook(ctx, q, p, per)
	return planned, err
}

func (s *Service) Goals(ctx context.Context, p platform.Principal) (GoalsView, error) {
	per, err := s.PeriodAt(ctx, p, nil)
	if err != nil {
		return GoalsView{}, err
	}
	goals, planned, err := s.goalBook(ctx, s.q, p, Period{Start: per.Start.Time, End: per.End.Time})
	if err != nil {
		return GoalsView{}, err
	}
	accs, err := s.q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID})
	if err != nil {
		return GoalsView{}, err
	}
	allocated := map[uuid.UUID]int64{}
	for _, g := range goals {
		allocated[g.AccountID] += g.Saved
	}
	out := GoalsView{Today: httpx.NewDate(s.today(p)), Period: per, PlannedSavings: planned, Goals: goals, Accounts: []SavingsAccount{}}
	for _, a := range accs {
		_, holds := allocated[a.ID]
		if a.ArchivedAt != nil || (a.Kind != "savings" && !holds) {
			continue
		}
		out.Accounts = append(out.Accounts, SavingsAccount{ID: a.ID, Name: a.Name, Balance: a.Balance, Allocated: allocated[a.ID], Free: a.Balance - allocated[a.ID]})
	}
	return out, nil
}

type GoalInput struct {
	Name         string      `json:"name"`
	TargetAmount int64       `json:"target_amount"`
	TargetDate   *httpx.Date `json:"target_date"`
	AccountID    uuid.UUID   `json:"account_id"`
	PerPeriod    int64       `json:"per_period"`
	Color        *string     `json:"color"`
	Archived     *bool       `json:"archived"`
	Saved        int64       `json:"saved"` // on create: already in the account for this goal; not counted as this period's saving
}

func (s *Service) checkGoal(ctx context.Context, q *findb.Queries, p platform.Principal, in *GoalInput) (string, *time.Time, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	if in.TargetAmount <= 0 {
		f.Add("target_amount", "harus lebih dari 0")
	}
	if in.PerPeriod < 0 {
		f.Add("per_period", "tidak boleh minus")
	}
	var date *time.Time
	if in.TargetDate != nil && !in.TargetDate.IsZero() {
		date = &in.TargetDate.Time
	}
	acc, err := q.GetAccount(ctx, findb.GetAccountParams{ID: in.AccountID, UserID: p.UserID})
	switch {
	case dbx.IsNotFound(err):
		f.Add("account_id", "akun tidak ditemukan")
	case err != nil:
		return "", nil, err
	case acc.ArchivedAt != nil:
		f.Add("account_id", "akun sudah diarsip")
	case isLiabilityKind(acc.Kind):
		f.Add("account_id", "tabungan tidak bisa disimpan di akun utang")
	}
	return name, date, f.Err()
}

func (s *Service) CreateGoal(ctx context.Context, p platform.Principal, in GoalInput) (Goal, error) {
	name, date, err := s.checkGoal(ctx, s.q, p, &in)
	if err != nil {
		return Goal{}, err
	}
	if in.Saved < 0 {
		return Goal{}, httpx.Validation(httpx.Fields{"saved": "tidak boleh minus"})
	}
	id, _ := uuid.NewV7()
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if _, err := q.CreateGoal(ctx, findb.CreateGoalParams{
			ID: id, UserID: p.UserID, Name: name, TargetAmount: in.TargetAmount, TargetDate: date,
			AccountID: in.AccountID, PerPeriod: in.PerPeriod, Color: in.Color,
		}); err != nil {
			return err
		}
		if in.Saved == 0 {
			return nil
		}
		claimed, err := q.AllocatedInAccount(ctx, in.AccountID)
		if err != nil {
			return err
		}
		balance, err := q.AccountBalance(ctx, in.AccountID)
		if err != nil {
			return err
		}
		if claimed+in.Saved > balance {
			return httpx.Validation(httpx.Fields{"saved": "saldo yang belum dialokasikan di akun ini cuma Rp" + rupiah(max(balance-claimed, 0))})
		}
		aid, _ := uuid.NewV7()
		_, err = q.CreateAllocation(ctx, findb.CreateAllocationParams{
			ID: aid, UserID: p.UserID, GoalID: id, AllocDate: s.today(p), Amount: in.Saved, Note: ptr(httpx.T(ctx, "Sudah terkumpul")), Opening: true,
		})
		return err
	})
	if err != nil {
		return Goal{}, err
	}
	return s.goalByID(ctx, p, id)
}

func (s *Service) goalByID(ctx context.Context, p platform.Principal, id uuid.UUID) (Goal, error) {
	v, err := s.Goals(ctx, p)
	if err != nil {
		return Goal{}, err
	}
	for _, g := range v.Goals {
		if g.ID == id {
			return g, nil
		}
	}
	return Goal{}, httpx.NotFound("Tabungan")
}

func (s *Service) UpdateGoal(ctx context.Context, p platform.Principal, id uuid.UUID, in GoalInput) (Goal, error) {
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetGoal(ctx, findb.GetGoalParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Tabungan")
		}
		if err != nil {
			return err
		}
		name, date, err := s.checkGoal(ctx, q, p, &in)
		if err != nil {
			return err
		}
		if in.AccountID != cur.AccountID {
			saved, err := q.GoalSaved(ctx, id)
			if err != nil {
				return err
			}
			if saved != 0 {
				return httpx.Validation(httpx.Fields{"account_id": "akun tidak bisa diganti selama masih ada dana di tabungan ini"})
			}
		}
		archived := cur.ArchivedAt
		if in.Archived != nil {
			if *in.Archived && archived == nil {
				now := time.Now()
				archived = &now
			} else if !*in.Archived {
				archived = nil
			}
		}
		_, err = q.UpdateGoal(ctx, findb.UpdateGoalParams{
			ID: id, UserID: p.UserID, Name: name, TargetAmount: in.TargetAmount, TargetDate: date,
			AccountID: in.AccountID, PerPeriod: in.PerPeriod, Color: in.Color, ArchivedAt: archived,
		})
		return err
	})
	if err != nil {
		return Goal{}, err
	}
	return s.goalByID(ctx, p, id)
}

type AllocationInput struct {
	Direction string     `json:"direction"` // "in" sets money aside, "out" takes it back
	Amount    int64      `json:"amount"`    // positive
	AccountID *uuid.UUID `json:"account_id"`
	TxnDate   httpx.Date `json:"txn_date"`
	Note      *string    `json:"note"`
}

// Allocate sets money aside for a goal or takes it back. With account_id the money really moves
// (a transfer between that account and the goal's); without it the money is already in the goal's
// account and only its earmark changes. Either way a goal can never claim more than its account holds.
func (s *Service) Allocate(ctx context.Context, p platform.Principal, goalID uuid.UUID, in AllocationInput) (Goal, error) {
	f := httpx.Fields{}
	if in.Direction != "in" && in.Direction != "out" {
		f.Add("direction", "harus in atau out")
	}
	if in.Amount <= 0 {
		f.Add("amount", "harus lebih dari 0")
	}
	today := s.today(p)
	if in.TxnDate.IsZero() {
		in.TxnDate = httpx.NewDate(today)
	} else if in.TxnDate.After(today) {
		f.Add("txn_date", "tidak boleh di masa depan")
	}
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		g, err := q.GetGoal(ctx, findb.GetGoalParams{ID: goalID, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Tabungan")
		}
		if err != nil {
			return err
		}
		if in.AccountID != nil {
			if *in.AccountID == g.AccountID {
				f.Add("account_id", "pilih akun lain, bukan akun tabungannya sendiri")
			} else if _, err := s.checkAccount(ctx, q, p, f, "account_id", in.AccountID); err != nil {
				return err
			}
		}
		if err := f.Err(); err != nil {
			return err
		}
		saved, err := q.GoalSaved(ctx, goalID)
		if err != nil {
			return err
		}
		claimed, err := q.AllocatedInAccount(ctx, g.AccountID)
		if err != nil {
			return err
		}
		balance, err := q.AccountBalance(ctx, g.AccountID)
		if err != nil {
			return err
		}
		amount := in.Amount
		note := cleanNote(in.Note)
		var txnID *uuid.UUID
		if in.Direction == "in" {
			if in.AccountID != nil {
				_, inLeg, err := insertTransfer(ctx, q, p, *in.AccountID, g.AccountID, amount, in.TxnDate.Time, defaultNote(note, "Nabung "+g.Name))
				if err != nil {
					return err
				}
				txnID, balance = &inLeg, balance+amount
			}
			if claimed+amount > balance {
				return httpx.Validation(httpx.Fields{"amount": "saldo yang belum dialokasikan di akun ini cuma Rp" + rupiah(max(balance-claimed, 0))})
			}
		} else {
			if amount > saved {
				return httpx.Validation(httpx.Fields{"amount": "dana di tabungan ini cuma Rp" + rupiah(max(saved, 0))})
			}
			if in.AccountID != nil {
				outLeg, _, err := insertTransfer(ctx, q, p, g.AccountID, *in.AccountID, amount, in.TxnDate.Time, defaultNote(note, httpx.T(ctx, "Ambil dari "+g.Name)))
				if err != nil {
					return err
				}
				txnID = &outLeg
			}
			amount = -amount
		}
		id, _ := uuid.NewV7()
		_, err = q.CreateAllocation(ctx, findb.CreateAllocationParams{
			ID: id, UserID: p.UserID, GoalID: goalID, AllocDate: in.TxnDate.Time, Amount: amount, TransactionID: txnID, Note: note,
		})
		return err
	})
	if err != nil {
		return Goal{}, err
	}
	return s.goalByID(ctx, p, goalID)
}

type Allocation struct {
	ID        uuid.UUID  `json:"id"`
	Date      httpx.Date `json:"date"`
	Amount    int64      `json:"amount"`
	Note      *string    `json:"note"`
	Moved     bool       `json:"moved"` // a transfer moved the money
	FromEvent bool       `json:"from_event"`
}

func (s *Service) Allocations(ctx context.Context, p platform.Principal, goalID uuid.UUID) ([]Allocation, error) {
	if _, err := s.q.GetGoal(ctx, findb.GetGoalParams{ID: goalID, UserID: p.UserID}); dbx.IsNotFound(err) {
		return nil, httpx.NotFound("Tabungan")
	} else if err != nil {
		return nil, err
	}
	rows, err := s.q.ListAllocations(ctx, findb.ListAllocationsParams{GoalID: goalID, UserID: p.UserID})
	if err != nil {
		return nil, err
	}
	out := make([]Allocation, 0, len(rows))
	for _, r := range rows {
		out = append(out, Allocation{
			ID: r.ID, Date: httpx.NewDate(r.AllocDate), Amount: r.Amount, Note: r.Note,
			Moved: r.TransferGroupID != nil, FromEvent: r.TransactionID != nil && r.TransferGroupID == nil,
		})
	}
	return out, nil
}

// UndoAllocation removes an allocation. One that moved money takes its transfer with it; one that
// came from an event expense can only go by changing that expense.
func (s *Service) UndoAllocation(ctx context.Context, p platform.Principal, goalID, allocID uuid.UUID) error {
	a, err := s.q.GetAllocation(ctx, findb.GetAllocationParams{ID: allocID, UserID: p.UserID})
	if dbx.IsNotFound(err) || (err == nil && a.GoalID != goalID) {
		return httpx.NotFound("Alokasi")
	}
	if err != nil {
		return err
	}
	if a.TransactionID == nil {
		if a.Amount > 0 {
			saved, err := s.q.GoalSaved(ctx, goalID)
			if err != nil {
				return err
			}
			if saved-a.Amount < 0 {
				return httpx.Conflict("Dana tabungan ini sudah dipakai, jadi alokasi ini tidak bisa dibatalkan.")
			}
		}
		return s.q.DeleteAllocation(ctx, findb.DeleteAllocationParams{ID: allocID, UserID: p.UserID})
	}
	t, err := s.q.GetTransaction(ctx, findb.GetTransactionParams{ID: *a.TransactionID, UserID: p.UserID})
	if err != nil {
		return err
	}
	if t.TransferGroupID == nil {
		return httpx.Conflict("Ini dari pengeluaran Acara. Ubah atau hapus transaksinya kalau mau membatalkan.")
	}
	return s.DeleteTransaction(ctx, p, t.ID)
}

// insertTransfer writes the two legs of a transfer inside an open transaction.
func insertTransfer(ctx context.Context, q *findb.Queries, p platform.Principal, from, to uuid.UUID, amount int64, date time.Time, note *string) (outID, inID uuid.UUID, err error) {
	group, _ := uuid.NewV7()
	outID, _ = uuid.NewV7()
	inID, _ = uuid.NewV7()
	for _, leg := range []findb.CreateTransactionParams{
		{ID: outID, UserID: p.UserID, AccountID: from, TxnDate: date, Amount: -amount, Kind: "transfer", Note: note, TransferGroupID: &group},
		{ID: inID, UserID: p.UserID, AccountID: to, TxnDate: date, Amount: amount, Kind: "transfer", Note: note, TransferGroupID: &group},
	} {
		if _, err = q.CreateTransaction(ctx, leg); err != nil {
			return
		}
	}
	return
}

func defaultNote(note *string, fallback string) *string {
	if note != nil {
		return note
	}
	return &fallback
}
