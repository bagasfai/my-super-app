package finance

import (
	"context"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type PeriodView struct {
	Start     httpx.Date  `json:"start"`
	End       httpx.Date  `json:"end"`
	IsCurrent bool        `json:"is_current"`
	Income    int64       `json:"income"`
	Expense   int64       `json:"expense"`
	Prev      *httpx.Date `json:"prev"` // a date inside the previous period, or null when there is no data before
	Next      *httpx.Date `json:"next"` // a date inside the next period, or null for the current one
}

// PeriodAt returns the payday period that contains `around`, with income/expense totals.
func (s *Service) PeriodAt(ctx context.Context, p platform.Principal, around *httpx.Date) (PeriodView, error) {
	rule, isHoliday, err := s.paydayRule(ctx, p)
	if err != nil {
		return PeriodView{}, err
	}
	today := s.today(p)
	on := today
	if around != nil && !around.IsZero() {
		on = around.Time
	}
	if on.After(today) {
		on = today
	}
	per := PeriodAround(on, rule, isHoliday)
	cur := PeriodAround(today, rule, isHoliday)
	totals, err := s.q.PeriodTotals(ctx, findb.PeriodTotalsParams{UserID: p.UserID, FromDate: per.Start, ToDate: per.End})
	if err != nil {
		return PeriodView{}, err
	}
	v := PeriodView{
		Start: httpx.NewDate(per.Start), End: httpx.NewDate(per.End), IsCurrent: per.Start.Equal(cur.Start),
		Income: totals.Income, Expense: totals.Expense,
	}
	earliest, err := s.q.EarliestTxnDate(ctx, p.UserID)
	if err != nil && !dbx.IsNotFound(err) {
		return PeriodView{}, err
	}
	if err == nil && earliest.Before(per.Start) {
		d := httpx.NewDate(per.Start.AddDate(0, 0, -1))
		v.Prev = &d
	}
	if !v.IsCurrent {
		d := httpx.NewDate(per.End.AddDate(0, 0, 1))
		v.Next = &d
	}
	return v, nil
}

type TodayExpense struct {
	ID            uuid.UUID `json:"id"`
	Amount        int64     `json:"amount"`
	Note          *string   `json:"note"`
	CategoryName  *string   `json:"category_name"`
	CategoryColor *string   `json:"category_color"`
}

type SafeSpendView struct {
	SafeSpendResult
	StartOfDayBalance int64          `json:"start_of_day_balance"`
	UnpaidBills       int64          `json:"unpaid_bills"`
	RoutineReserve    int64          `json:"routine_reserve"`
	PlannedSavings    int64          `json:"planned_savings"`
	EventReserve      int64          `json:"event_reserve"`
	DaysLeft          int            `json:"days_left"`
	Today             []TodayExpense `json:"today_expenses"`
}

func (s *Service) SafeToSpend(ctx context.Context, p platform.Principal) (SafeSpendView, error) {
	rule, isHoliday, err := s.paydayRule(ctx, p)
	if err != nil {
		return SafeSpendView{}, err
	}
	today := s.today(p)
	per := PeriodAround(today, rule, isHoliday)
	start, err := s.q.SpendableBalanceBefore(ctx, findb.SpendableBalanceBeforeParams{UserID: p.UserID, TxnDate: today})
	if err != nil {
		return SafeSpendView{}, err
	}
	rows, err := s.q.ExpensesOnDate(ctx, findb.ExpensesOnDateParams{UserID: p.UserID, TxnDate: today})
	if err != nil {
		return SafeSpendView{}, err
	}
	items := make([]TodayExpense, 0, len(rows))
	var spent int64
	for _, r := range rows {
		spent -= r.Amount
		items = append(items, TodayExpense{ID: r.ID, Amount: r.Amount, Note: r.Note, CategoryName: r.CategoryName, CategoryColor: r.CategoryColor})
	}
	in := SafeSpendInput{StartOfDayBalance: start, DaysLeft: daysBetween(today, per.End) + 1, SpentToday: spent}
	return SafeSpendView{
		SafeSpendResult:   ComputeSafeSpend(in),
		StartOfDayBalance: in.StartOfDayBalance, UnpaidBills: in.UnpaidBills, RoutineReserve: in.RoutineReserve,
		PlannedSavings: in.PlannedSavings, EventReserve: in.EventReserve, DaysLeft: in.DaysLeft, Today: items,
	}, nil
}

type Home struct {
	Today         httpx.Date    `json:"today"`
	SafeToSpend   SafeSpendView `json:"safe_to_spend"`
	Period        PeriodView    `json:"period"`
	TopCategories []Category    `json:"top_categories"`
	LastAccountID *uuid.UUID    `json:"last_account_id"`
	HasAccounts   bool          `json:"has_accounts"`
}

// Home bundles what the Transaksi screen needs so a phone on a weak signal makes one request.
func (s *Service) Home(ctx context.Context, p platform.Principal) (Home, error) {
	safe, err := s.SafeToSpend(ctx, p)
	if err != nil {
		return Home{}, err
	}
	per, err := s.PeriodAt(ctx, p, nil)
	if err != nil {
		return Home{}, err
	}
	top, err := s.TopCategories(ctx, p, 3)
	if err != nil {
		return Home{}, err
	}
	h := Home{Today: httpx.NewDate(s.today(p)), SafeToSpend: safe, Period: per, TopCategories: top}
	last, err := s.q.LastExpenseAccount(ctx, p.UserID)
	switch {
	case err == nil:
		h.LastAccountID = &last
	case !dbx.IsNotFound(err):
		return Home{}, err
	}
	accs, err := s.q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID})
	if err != nil {
		return Home{}, err
	}
	h.HasAccounts = len(accs) > 0
	return h, nil
}
