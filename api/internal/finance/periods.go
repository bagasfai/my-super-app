package finance

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
)

// salaryWindow is how far a salary may land from the expected payday and still start that period.
const salaryWindow = 7

// payCalendar is the user's payday rule plus holidays, loaded once per request.
type payCalendar struct {
	rule      PaydayRule
	isHoliday IsHoliday
}

// resolvedPeriod is a period with its stored row, if one exists yet.
type resolvedPeriod struct {
	Period
	Expected time.Time
	Row      *findb.FinancePeriod
}

func (s *Service) payCalendar(ctx context.Context, p platform.Principal) (payCalendar, error) {
	rule, isHoliday, err := s.paydayRule(ctx, p)
	return payCalendar{rule, isHoliday}, err
}

// resolvePeriod finds the period containing `on`, using real salary dates where they were recorded.
func (s *Service) resolvePeriod(ctx context.Context, q *findb.Queries, p platform.Principal, cal payCalendar, on time.Time) (resolvedPeriod, error) {
	rows, err := q.ListPeriodRows(ctx, findb.ListPeriodRowsParams{
		UserID: p.UserID, FromDate: on.AddDate(0, -3, 0), ToDate: on.AddDate(0, 3, 0),
	})
	if err != nil {
		return resolvedPeriod{}, err
	}
	actual := make(map[time.Time]time.Time, len(rows))
	byExpected := make(map[time.Time]*findb.FinancePeriod, len(rows))
	for i := range rows {
		actual[rows[i].ExpectedStart] = rows[i].StartDate
		byExpected[rows[i].ExpectedStart] = &rows[i]
	}
	per, exp := PeriodFor(on, cal.rule, cal.isHoliday, actual)
	return resolvedPeriod{Period: per, Expected: exp, Row: byExpected[exp]}, nil
}

// ensureRow creates the period's row on first use, with the default plan. This is the lazy part:
// a period gets a row the first time the app looks at it, not on a schedule.
func (s *Service) ensureRow(ctx context.Context, q *findb.Queries, p platform.Principal, rp *resolvedPeriod) error {
	if rp.Row != nil {
		return nil
	}
	id, _ := uuid.NewV7()
	if err := q.EnsurePeriodRow(ctx, findb.EnsurePeriodRowParams{ID: id, UserID: p.UserID, ExpectedStart: rp.Expected}); err != nil {
		return err
	}
	row, err := q.GetPeriodRowByExpected(ctx, findb.GetPeriodRowByExpectedParams{UserID: p.UserID, ExpectedStart: rp.Expected})
	if err != nil {
		return err
	}
	rp.Row = &row
	return nil
}

// syncSalary keeps period starts in step with salary transactions. It first undoes any start this
// transaction moved before, then, if it is a salary near a payday, moves that period's start to it.
// Call it inside the same database transaction as the change, before a delete.
func (s *Service) syncSalary(ctx context.Context, q *findb.Queries, p platform.Principal, txnID uuid.UUID, kind string, categoryID *uuid.UUID, on time.Time, deleted bool) error {
	moved, err := q.PeriodsBySalaryTxn(ctx, findb.PeriodsBySalaryTxnParams{UserID: p.UserID, SalaryTxnID: &txnID})
	if err != nil {
		return err
	}
	for _, r := range moved {
		if err := q.ResetPeriodStart(ctx, r.ID); err != nil {
			return err
		}
	}
	if deleted || kind != "income" || categoryID == nil {
		return nil
	}
	key, err := q.GetCategorySystemKey(ctx, *categoryID)
	if err != nil {
		if dbx.IsNotFound(err) {
			return nil
		}
		return err
	}
	if key == nil || *key != keySalary {
		return nil
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return err
	}
	exp, ok := NearestPayday(on, cal.rule, cal.isHoliday, salaryWindow)
	if !ok {
		return nil
	}
	rp := resolvedPeriod{Expected: exp}
	row, err := q.GetPeriodRowByExpected(ctx, findb.GetPeriodRowByExpectedParams{UserID: p.UserID, ExpectedStart: exp})
	switch {
	case err == nil:
		rp.Row = &row
	case !dbx.IsNotFound(err):
		return err
	}
	if err := s.ensureRow(ctx, q, p, &rp); err != nil {
		return err
	}
	if rp.Row.SalaryTxnID != nil && !on.Before(rp.Row.StartDate) {
		return nil
	}
	return q.SetPeriodSalary(ctx, findb.SetPeriodSalaryParams{ID: rp.Row.ID, StartDate: on, SalaryTxnID: &txnID})
}
