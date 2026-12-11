// Package finance holds everything about money: accounts, categories, transactions, periods.
// It may import core; core never imports finance.
package finance

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
)

// HolidayReader is the slice of core that finance needs. A small interface keeps tests free of a database.
type HolidayReader interface {
	ListHolidaysBetween(ctx context.Context, arg coredb.ListHolidaysBetweenParams) ([]coredb.ListHolidaysBetweenRow, error)
}

type IdempotencyStore interface {
	GetIdempotencyKey(ctx context.Context, arg coredb.GetIdempotencyKeyParams) (coredb.GetIdempotencyKeyRow, error)
	SaveIdempotencyKey(ctx context.Context, arg coredb.SaveIdempotencyKeyParams) error
}

type Service struct {
	pool     *pgxpool.Pool
	q        *findb.Queries
	clock    platform.Clock
	holidays HolidayReader
	idem     IdempotencyStore
	tags     TagChecker
}

type TagChecker interface {
	CountOwnedTags(ctx context.Context, arg coredb.CountOwnedTagsParams) (int64, error)
}

func NewService(pool *pgxpool.Pool, clock platform.Clock, core *coredb.Queries) *Service {
	return &Service{pool: pool, q: findb.New(pool), clock: clock, holidays: core, idem: core, tags: core}
}

func (s *Service) today(p platform.Principal) time.Time { return platform.Today(s.clock, p.Timezone) }

func (s *Service) paydayRule(ctx context.Context, p platform.Principal) (PaydayRule, IsHoliday, error) {
	st, err := s.q.GetSettings(ctx, p.UserID)
	if err != nil {
		return PaydayRule{}, nil, err
	}
	today := s.today(p)
	rows, err := s.holidays.ListHolidaysBetween(ctx, coredb.ListHolidaysBetweenParams{
		Country: st.HolidayCountry, FromDate: today.AddDate(-2, 0, 0), ToDate: today.AddDate(1, 0, 0),
	})
	if err != nil {
		return PaydayRule{}, nil, err
	}
	set := make(map[time.Time]bool, len(rows))
	for _, h := range rows {
		if h.IsCollectiveLeave && !st.CountCollectiveLeave {
			continue
		}
		set[h.Date] = true
	}
	return PaydayRule{Day: int(st.PaydayDay), Shift: st.PaydayShift}, func(d time.Time) bool { return set[d] }, nil
}
