package finance

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

var accountKinds = []string{"cash", "bank", "ewallet", "savings", "investment", "credit_card", "paylater", "loan"}

func isLiabilityKind(kind string) bool {
	return kind == "credit_card" || kind == "paylater" || kind == "loan"
}

type Account struct {
	ID             uuid.UUID   `json:"id"`
	Name           string      `json:"name"`
	Kind           string      `json:"kind"`
	IsLiability    bool        `json:"is_liability"`
	IsSpendable    bool        `json:"is_spendable"`
	CreditLimit    *int64      `json:"credit_limit"`
	AvailableLimit *int64      `json:"available_limit"`
	StatementDay   *int16      `json:"statement_day"`
	DueDay         *int16      `json:"due_day"`
	Icon           *string     `json:"icon"`
	Color          *string     `json:"color"`
	SortOrder      int32       `json:"sort_order"`
	Archived       bool        `json:"archived"`
	Balance        int64       `json:"balance"`
	LastUsed       *httpx.Date `json:"last_used"`
}

type NetWorth struct {
	Money    int64 `json:"money"`
	Debt     int64 `json:"debt"`
	NetWorth int64 `json:"net_worth"`
}

func toAccount(a findb.FinanceAccount, balance int64) Account {
	out := Account{
		ID: a.ID, Name: a.Name, Kind: a.Kind, IsLiability: isLiabilityKind(a.Kind), IsSpendable: a.IsSpendable,
		CreditLimit: a.CreditLimit, StatementDay: a.StatementDay, DueDay: a.DueDay, Icon: a.Icon, Color: a.Color,
		SortOrder: a.SortOrder, Archived: a.ArchivedAt != nil, Balance: balance,
	}
	if a.CreditLimit != nil {
		avail := *a.CreditLimit + balance // balance is negative while you owe
		out.AvailableLimit = &avail
	}
	return out
}

func (s *Service) ListAccounts(ctx context.Context, p platform.Principal, includeArchived bool) ([]Account, NetWorth, error) {
	rows, err := s.q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID, IncludeArchived: includeArchived})
	if err != nil {
		return nil, NetWorth{}, err
	}
	used, err := s.q.LastUsedDates(ctx, p.UserID)
	if err != nil {
		return nil, NetWorth{}, err
	}
	lastUsed := make(map[uuid.UUID]time.Time, len(used))
	for _, u := range used {
		lastUsed[u.AccountID] = u.LastDate
	}
	out := make([]Account, 0, len(rows))
	var nw NetWorth
	for _, r := range rows {
		a := toAccount(findb.FinanceAccount{
			ID: r.ID, UserID: r.UserID, Name: r.Name, Kind: r.Kind, IsSpendable: r.IsSpendable, CreditLimit: r.CreditLimit,
			StatementDay: r.StatementDay, DueDay: r.DueDay, Icon: r.Icon, Color: r.Color, SortOrder: r.SortOrder,
			ArchivedAt: r.ArchivedAt, CreatedAt: r.CreatedAt,
		}, r.Balance)
		if d, ok := lastUsed[r.ID]; ok {
			hd := httpx.NewDate(d)
			a.LastUsed = &hd
		}
		if !a.Archived {
			if a.IsLiability {
				nw.Debt -= a.Balance
			} else {
				nw.Money += a.Balance
			}
		}
		out = append(out, a)
	}
	nw.NetWorth = nw.Money - nw.Debt
	return out, nw, nil
}

func (s *Service) GetAccount(ctx context.Context, p platform.Principal, id uuid.UUID) (Account, error) {
	r, err := s.q.GetAccountWithBalance(ctx, findb.GetAccountWithBalanceParams{ID: id, UserID: p.UserID})
	if dbx.IsNotFound(err) {
		return Account{}, httpx.NotFound("Akun")
	}
	if err != nil {
		return Account{}, err
	}
	return toAccount(findb.FinanceAccount{
		ID: r.ID, UserID: r.UserID, Name: r.Name, Kind: r.Kind, IsSpendable: r.IsSpendable, CreditLimit: r.CreditLimit,
		StatementDay: r.StatementDay, DueDay: r.DueDay, Icon: r.Icon, Color: r.Color, SortOrder: r.SortOrder,
		ArchivedAt: r.ArchivedAt, CreatedAt: r.CreatedAt,
	}, r.Balance), nil
}

type CreateAccountInput struct {
	Name           string      `json:"name"`
	Kind           string      `json:"kind"`
	IsSpendable    *bool       `json:"is_spendable"`
	CreditLimit    *int64      `json:"credit_limit"`
	StatementDay   *int16      `json:"statement_day"`
	DueDay         *int16      `json:"due_day"`
	Icon           *string     `json:"icon"`
	Color          *string     `json:"color"`
	SortOrder      int32       `json:"sort_order"`
	OpeningBalance int64       `json:"opening_balance"` // signed: debt is negative
	OpeningDate    *httpx.Date `json:"opening_date"`
}

func validDay(d *int16) bool { return d == nil || (*d >= 1 && *d <= 31) }

// CreateAccount stores the account and, when the balance isn't zero, an "opening" transaction,
// so the balance is always SUM(amount) with no special cases.
func (s *Service) CreateAccount(ctx context.Context, p platform.Principal, in CreateAccountInput) (Account, error) {
	in.Name = strings.TrimSpace(in.Name)
	f := httpx.Fields{}
	if in.Name == "" {
		f.Add("name", "wajib diisi")
	}
	if !slices.Contains(accountKinds, in.Kind) {
		f.Add("kind", "jenis akun tidak dikenal")
	}
	if in.CreditLimit != nil && *in.CreditLimit < 0 {
		f.Add("credit_limit", "tidak boleh minus")
	}
	if !validDay(in.StatementDay) {
		f.Add("statement_day", "harus 1-31")
	}
	if !validDay(in.DueDay) {
		f.Add("due_day", "harus 1-31")
	}
	today := s.today(p)
	openDate := today
	if in.OpeningDate != nil && !in.OpeningDate.IsZero() {
		openDate = in.OpeningDate.Time
		if openDate.After(today) {
			f.Add("opening_date", "tidak boleh di masa depan")
		}
	}
	if err := f.Err(); err != nil {
		return Account{}, err
	}
	spendable := in.Kind != "savings" && in.Kind != "investment"
	if in.IsSpendable != nil {
		spendable = *in.IsSpendable
	}
	id, _ := uuid.NewV7()
	var acc findb.FinanceAccount
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		var err error
		acc, err = q.CreateAccount(ctx, findb.CreateAccountParams{
			ID: id, UserID: p.UserID, Name: in.Name, Kind: in.Kind, IsSpendable: spendable,
			CreditLimit: in.CreditLimit, StatementDay: in.StatementDay, DueDay: in.DueDay,
			Icon: in.Icon, Color: in.Color, SortOrder: in.SortOrder,
		})
		if dbx.IsUniqueViolation(err) {
			return httpx.Validation(map[string]string{"name": "nama akun sudah dipakai"})
		}
		if err != nil || in.OpeningBalance == 0 {
			return err
		}
		txnID, _ := uuid.NewV7()
		_, err = q.CreateTransaction(ctx, findb.CreateTransactionParams{
			ID: txnID, UserID: p.UserID, AccountID: acc.ID, TxnDate: openDate, Amount: in.OpeningBalance, Kind: "opening",
		})
		return err
	})
	if err != nil {
		return Account{}, err
	}
	return toAccount(acc, in.OpeningBalance), nil
}

type UpdateAccountInput struct {
	Name         *string `json:"name"`
	IsSpendable  *bool   `json:"is_spendable"`
	CreditLimit  *int64  `json:"credit_limit"`
	StatementDay *int16  `json:"statement_day"`
	DueDay       *int16  `json:"due_day"`
	Icon         *string `json:"icon"`
	Color        *string `json:"color"`
	SortOrder    *int32  `json:"sort_order"`
	Archived     *bool   `json:"archived"`
}

func (s *Service) UpdateAccount(ctx context.Context, p platform.Principal, id uuid.UUID, in UpdateAccountInput) (Account, error) {
	f := httpx.Fields{}
	if in.Name != nil {
		*in.Name = strings.TrimSpace(*in.Name)
		if *in.Name == "" {
			f.Add("name", "tidak boleh kosong")
		}
	}
	if !validDay(in.StatementDay) {
		f.Add("statement_day", "harus 1-31")
	}
	if !validDay(in.DueDay) {
		f.Add("due_day", "harus 1-31")
	}
	if err := f.Err(); err != nil {
		return Account{}, err
	}
	_, err := s.q.UpdateAccount(ctx, findb.UpdateAccountParams{
		ID: id, UserID: p.UserID, Name: in.Name, IsSpendable: in.IsSpendable, CreditLimit: in.CreditLimit,
		StatementDay: in.StatementDay, DueDay: in.DueDay, Icon: in.Icon, Color: in.Color, SortOrder: in.SortOrder,
		Archived: in.Archived,
	})
	if dbx.IsNotFound(err) {
		return Account{}, httpx.NotFound("Akun")
	}
	if dbx.IsUniqueViolation(err) {
		return Account{}, httpx.Validation(map[string]string{"name": "nama akun sudah dipakai"})
	}
	if err != nil {
		return Account{}, err
	}
	return s.GetAccount(ctx, p, id)
}

// SetBalance records the difference between the real balance and the app's as an "adjustment".
func (s *Service) SetBalance(ctx context.Context, p platform.Principal, id uuid.UUID, target int64, on *httpx.Date, note *string) (Account, error) {
	acc, err := s.q.GetAccount(ctx, findb.GetAccountParams{ID: id, UserID: p.UserID})
	if dbx.IsNotFound(err) {
		return Account{}, httpx.NotFound("Akun")
	}
	if err != nil {
		return Account{}, err
	}
	if acc.ArchivedAt != nil {
		return Account{}, httpx.Conflict("Akun sudah diarsip")
	}
	when := s.today(p)
	if on != nil && !on.IsZero() {
		if on.After(when) {
			return Account{}, httpx.Validation(map[string]string{"txn_date": "tidak boleh di masa depan"})
		}
		when = on.Time
	}
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		current, err := q.AccountBalance(ctx, id)
		if err != nil {
			return err
		}
		diff := target - current
		if diff == 0 {
			return nil
		}
		cat, err := q.GetCategoryBySystemKey(ctx, findb.GetCategoryBySystemKeyParams{UserID: p.UserID, SystemKey: ptr(keyAdjustment)})
		if err != nil {
			return err
		}
		txnID, _ := uuid.NewV7()
		_, err = q.CreateTransaction(ctx, findb.CreateTransactionParams{
			ID: txnID, UserID: p.UserID, AccountID: id, TxnDate: when, Amount: diff, Kind: "adjustment",
			CategoryID: &cat.ID, Note: note,
		})
		return err
	})
	if err != nil {
		return Account{}, err
	}
	return s.GetAccount(ctx, p, id)
}

func ptr[T any](v T) *T { return &v }
