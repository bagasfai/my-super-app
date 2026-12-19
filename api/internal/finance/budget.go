package finance

import (
	"context"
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

// rolloverDepth caps how many past periods a rollover is carried through.
const rolloverDepth = 6

type BudgetLine struct {
	ID               uuid.UUID   `json:"id"`
	PlanID           uuid.UUID   `json:"plan_id"`
	Name             string      `json:"name"`
	Amount           int64       `json:"amount"`
	ReserveRemaining bool        `json:"reserve_remaining"`
	Rollover         bool        `json:"rollover"`
	SortOrder        int32       `json:"sort_order"`
	CategoryIDs      []uuid.UUID `json:"category_ids"`
	TagIDs           []uuid.UUID `json:"tag_ids"`
}

type BudgetPlan struct {
	ID        uuid.UUID    `json:"id"`
	Name      string       `json:"name"`
	Archived  bool         `json:"archived"`
	IsDefault bool         `json:"is_default"`
	Total     int64        `json:"total"`
	Lines     []BudgetLine `json:"lines"`
}

// planBook is every plan and line of a user, loaded together because they are small.
type planBook struct {
	plans     []findb.FinanceBudgetPlan
	lines     map[uuid.UUID][]BudgetLine // by plan
	defaultID *uuid.UUID
}

func (s *Service) loadPlans(ctx context.Context, q *findb.Queries, p platform.Principal, includeArchived bool) (planBook, error) {
	plans, err := q.ListPlans(ctx, findb.ListPlansParams{UserID: p.UserID, IncludeArchived: includeArchived})
	if err != nil {
		return planBook{}, err
	}
	lines, err := q.ListLinesForUser(ctx, p.UserID)
	if err != nil {
		return planBook{}, err
	}
	cats, err := q.LineCategoriesForUser(ctx, p.UserID)
	if err != nil {
		return planBook{}, err
	}
	tags, err := q.LineTagsForUser(ctx, p.UserID)
	if err != nil {
		return planBook{}, err
	}
	st, err := q.GetSettings(ctx, p.UserID)
	if err != nil {
		return planBook{}, err
	}
	catsBy := map[uuid.UUID][]uuid.UUID{}
	for _, c := range cats {
		catsBy[c.LineID] = append(catsBy[c.LineID], c.CategoryID)
	}
	tagsBy := map[uuid.UUID][]uuid.UUID{}
	for _, t := range tags {
		tagsBy[t.LineID] = append(tagsBy[t.LineID], t.TagID)
	}
	book := planBook{plans: plans, lines: map[uuid.UUID][]BudgetLine{}, defaultID: st.DefaultPlanID}
	for _, l := range lines {
		book.lines[l.PlanID] = append(book.lines[l.PlanID], BudgetLine{
			ID: l.ID, PlanID: l.PlanID, Name: l.Name, Amount: l.Amount, ReserveRemaining: l.ReserveRemaining,
			Rollover: l.Rollover, SortOrder: l.SortOrder,
			CategoryIDs: nonNil(catsBy[l.ID]), TagIDs: nonNil(tagsBy[l.ID]),
		})
	}
	return book, nil
}

func nonNil(ids []uuid.UUID) []uuid.UUID {
	if ids == nil {
		return []uuid.UUID{}
	}
	return ids
}

func (b planBook) plan(id uuid.UUID) BudgetPlan {
	for _, pl := range b.plans {
		if pl.ID == id {
			return b.view(pl)
		}
	}
	return BudgetPlan{}
}

func (b planBook) view(pl findb.FinanceBudgetPlan) BudgetPlan {
	lines := b.lines[pl.ID]
	if lines == nil {
		lines = []BudgetLine{}
	}
	var total int64
	for _, l := range lines {
		total += l.Amount
	}
	return BudgetPlan{
		ID: pl.ID, Name: pl.Name, Archived: pl.ArchivedAt != nil,
		IsDefault: b.defaultID != nil && *b.defaultID == pl.ID, Total: total, Lines: lines,
	}
}

func indexLines(lines []BudgetLine) LineIndex {
	idx := LineIndex{ByTag: map[uuid.UUID]uuid.UUID{}, ByCategory: map[uuid.UUID]uuid.UUID{}}
	for _, l := range lines {
		for _, t := range l.TagIDs {
			idx.ByTag[t] = l.ID
		}
		for _, c := range l.CategoryIDs {
			idx.ByCategory[c] = l.ID
		}
	}
	return idx
}

// spending is what a period's expenses add up to, per budget line.
type spending struct {
	byLine      map[uuid.UUID]int64 // whole period
	beforeDay   map[uuid.UUID]int64 // before `day`
	onDayByLine map[uuid.UUID]int64 // on `day`
	unbudgeted  int64
	onDayOther  int64                   // spent on `day` that is not on any line
	onDayTxns   map[uuid.UUID]uuid.UUID // expense on `day` -> its line
}

func (s *Service) spend(ctx context.Context, q *findb.Queries, p platform.Principal, per Period, idx LineIndex, day time.Time) (spending, error) {
	rows, err := q.ExpensesForBudget(ctx, findb.ExpensesForBudgetParams{UserID: p.UserID, FromDate: per.Start, ToDate: per.End})
	if err != nil {
		return spending{}, err
	}
	sp := spending{byLine: map[uuid.UUID]int64{}, beforeDay: map[uuid.UUID]int64{}, onDayByLine: map[uuid.UUID]int64{}, onDayTxns: map[uuid.UUID]uuid.UUID{}}
	for _, r := range rows {
		amt := -r.Amount
		line, ok := AssignLine(BudgetTxn{CategoryID: r.CategoryID, ParentCategoryID: r.ParentCategoryID, TagIDs: r.TagIds}, idx)
		switch {
		case !ok:
			sp.unbudgeted += amt
			if r.TxnDate.Equal(day) && r.FromWallet {
				sp.onDayOther += amt
			}
		default:
			sp.byLine[line] += amt
			if r.TxnDate.Before(day) {
				sp.beforeDay[line] += amt
			} else if r.TxnDate.Equal(day) && r.FromWallet {
				sp.onDayByLine[line] += amt
				sp.onDayTxns[r.ID] = line
			}
		}
	}
	return sp, nil
}

// rolloverIn works out what each rollover line carries into `rp` from earlier periods on the same plan.
// It is computed from the transactions every time, so editing an old expense keeps it right.
func (s *Service) rolloverIn(ctx context.Context, q *findb.Queries, p platform.Principal, cal payCalendar, rp resolvedPeriod, lines []BudgetLine) (map[uuid.UUID]int64, error) {
	out := map[uuid.UUID]int64{}
	var rolling []BudgetLine
	for _, l := range lines {
		if l.Rollover {
			rolling = append(rolling, l)
		}
	}
	if len(rolling) == 0 || rp.Row == nil || rp.Row.PlanID == nil {
		return out, nil
	}
	plan := *rp.Row.PlanID
	var chain []Period // newest first
	cur := rp
	for range rolloverDepth {
		prev, err := s.resolvePeriod(ctx, q, p, cal, cur.Start.AddDate(0, 0, -1))
		if err != nil {
			return nil, err
		}
		if prev.Row == nil || prev.Row.PlanID == nil || *prev.Row.PlanID != plan {
			break
		}
		chain = append(chain, prev.Period)
		cur = prev
	}
	from, err := s.trackedFrom(ctx, q, p)
	if err != nil {
		return nil, err
	}
	idx := indexLines(lines)
	for i := len(chain) - 1; i >= 0; i-- {
		sp, err := s.spend(ctx, q, p, chain[i], idx, chain[i].End.AddDate(0, 0, 1))
		if err != nil {
			return nil, err
		}
		for _, l := range rolling {
			out[l.ID] = Allowance(l.Amount, chain[i], from) + out[l.ID] - sp.byLine[l.ID]
		}
	}
	return out, nil
}

type BudgetLineView struct {
	BudgetLine
	Allowance  int64 `json:"allowance"` // the amount for this period: less than amount when recording began mid-period
	Settled    bool  `json:"settled"`   // marked paid for this period, so a Rutin line reserves nothing
	RolloverIn int64 `json:"rollover_in"`
	Spent      int64 `json:"spent"`
	Left       int64 `json:"left"`
}

type BudgetView struct {
	Period     PeriodView       `json:"period"`
	PeriodID   uuid.UUID        `json:"period_id"`
	Today      httpx.Date       `json:"today"`
	Plan       *BudgetPlanBrief `json:"plan"`
	Plans      []BudgetPlan     `json:"plans"`
	Lines      []BudgetLineView `json:"lines"`
	Total      int64            `json:"total"`
	Spent      int64            `json:"spent"`
	Unbudgeted int64            `json:"unbudgeted"`
	// TrackedFrom is set when recording began inside this period and allowances were cut to the days left.
	TrackedFrom *httpx.Date `json:"tracked_from"`
}

type BudgetPlanBrief struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

// Budget is the Anggaran screen: each line of the period's plan with its allowance, rollover and spending.
func (s *Service) Budget(ctx context.Context, p platform.Principal, around *httpx.Date) (BudgetView, error) {
	per, err := s.PeriodAt(ctx, p, around)
	if err != nil {
		return BudgetView{}, err
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return BudgetView{}, err
	}
	var v BudgetView
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		rp, err := s.resolvePeriod(ctx, q, p, cal, per.Start.Time)
		if err != nil {
			return err
		}
		if err := s.ensureRow(ctx, q, p, &rp); err != nil {
			return err
		}
		book, err := s.loadPlans(ctx, q, p, false)
		if err != nil {
			return err
		}
		v = BudgetView{Period: per, PeriodID: rp.Row.ID, Today: httpx.NewDate(s.today(p)), Plans: []BudgetPlan{}, Lines: []BudgetLineView{}}
		for _, pl := range book.plans {
			v.Plans = append(v.Plans, book.view(pl))
		}
		var lines []BudgetLine
		if rp.Row.PlanID != nil {
			pl := book.plan(*rp.Row.PlanID)
			if pl.ID != uuid.Nil {
				v.Plan = &BudgetPlanBrief{ID: pl.ID, Name: pl.Name}
				lines = pl.Lines
			}
		}
		idx := indexLines(lines)
		sp, err := s.spend(ctx, q, p, rp.Period, idx, rp.End.AddDate(0, 0, 1))
		if err != nil {
			return err
		}
		roll, err := s.rolloverIn(ctx, q, p, cal, rp, lines)
		if err != nil {
			return err
		}
		from, err := s.trackedFrom(ctx, q, p)
		if err != nil {
			return err
		}
		if from.After(rp.Start) && !from.After(rp.End) {
			d := httpx.NewDate(from)
			v.TrackedFrom = &d
		}
		settled, err := s.settledLines(ctx, q, rp)
		if err != nil {
			return err
		}
		for _, l := range lines {
			lv := BudgetLineView{BudgetLine: l, Allowance: Allowance(l.Amount, rp.Period, from), Settled: settled[l.ID], RolloverIn: roll[l.ID], Spent: sp.byLine[l.ID]}
			lv.Left = lv.Allowance + lv.RolloverIn - lv.Spent
			if lv.Settled {
				// Paid outside the app: nothing is left to spend on it, and its allowance counts as used.
				lv.Left = 0
				v.Total += lv.Spent
			} else {
				v.Total += lv.Allowance + lv.RolloverIn
			}
			v.Spent += lv.Spent
			v.Lines = append(v.Lines, lv)
		}
		v.Unbudgeted = sp.unbudgeted
		return nil
	})
	return v, err
}

// routineReserve is R in safe-to-spend: what is still set aside for Rutin lines before today.
// It also returns today's spending that counts against the daily number (everything not on a
// Rutin line) and which of today's expenses were on a Rutin line.
func (s *Service) routineReserve(ctx context.Context, q *findb.Queries, p platform.Principal, cal payCalendar, rp resolvedPeriod, today time.Time) (reserve, spentToday int64, routineToday map[uuid.UUID]bool, err error) {
	book, err := s.loadPlans(ctx, q, p, true)
	if err != nil {
		return 0, 0, nil, err
	}
	var lines []BudgetLine
	if rp.Row != nil && rp.Row.PlanID != nil {
		lines = book.lines[*rp.Row.PlanID]
	}
	idx := indexLines(lines)
	sp, err := s.spend(ctx, q, p, rp.Period, idx, today)
	if err != nil {
		return 0, 0, nil, err
	}
	roll, err := s.rolloverIn(ctx, q, p, cal, rp, lines)
	if err != nil {
		return 0, 0, nil, err
	}
	from, err := s.trackedFrom(ctx, q, p)
	if err != nil {
		return 0, 0, nil, err
	}
	settled, err := s.settledLines(ctx, q, rp)
	if err != nil {
		return 0, 0, nil, err
	}
	routineLine := map[uuid.UUID]bool{}
	spentToday = sp.onDayOther
	for _, l := range lines {
		if l.ReserveRemaining {
			routineLine[l.ID] = true
			if !settled[l.ID] {
				reserve += max(0, Allowance(l.Amount, rp.Period, from)+roll[l.ID]-sp.beforeDay[l.ID])
			}
		} else {
			spentToday += sp.onDayByLine[l.ID]
		}
	}
	routineToday = map[uuid.UUID]bool{}
	for txn, line := range sp.onDayTxns {
		if routineLine[line] {
			routineToday[txn] = true
		}
	}
	return reserve, spentToday, routineToday, nil
}

// trackedFrom is the day the user started recording: their earliest transaction, or today when
// there is none yet.
func (s *Service) trackedFrom(ctx context.Context, q *findb.Queries, p platform.Principal) (time.Time, error) {
	d, err := q.EarliestTxnDate(ctx, p.UserID)
	if dbx.IsNotFound(err) {
		return s.today(p), nil
	}
	return d, err
}

// settledLines is the set of lines marked paid in the period.
func (s *Service) settledLines(ctx context.Context, q *findb.Queries, rp resolvedPeriod) (map[uuid.UUID]bool, error) {
	out := map[uuid.UUID]bool{}
	if rp.Row == nil {
		return out, nil
	}
	ids, err := q.SettledLines(ctx, rp.Row.ID)
	if err != nil {
		return nil, err
	}
	for _, id := range ids {
		out[id] = true
	}
	return out, nil
}

// SetLineSettled marks a budget line paid, or not, for one period.
func (s *Service) SetLineSettled(ctx context.Context, p platform.Principal, periodID, lineID uuid.UUID, settled bool) error {
	if _, err := s.q.GetPeriodRow(ctx, findb.GetPeriodRowParams{ID: periodID, UserID: p.UserID}); err != nil {
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Periode")
		}
		return err
	}
	if _, err := s.q.GetLine(ctx, findb.GetLineParams{ID: lineID, UserID: p.UserID}); err != nil {
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Baris anggaran")
		}
		return err
	}
	if settled {
		return s.q.SettleLine(ctx, findb.SettleLineParams{PeriodID: periodID, LineID: lineID})
	}
	return s.q.UnsettleLine(ctx, findb.UnsettleLineParams{PeriodID: periodID, LineID: lineID})
}

type PlanInput struct {
	Name      string     `json:"name"`
	CopyFrom  *uuid.UUID `json:"copy_from"`
	IsDefault *bool      `json:"is_default"`
}

func cleanName(f httpx.Fields, field, name string) string {
	name = strings.TrimSpace(name)
	if name == "" {
		f.Add(field, "wajib diisi")
	} else if len([]rune(name)) > 40 {
		f.Add(field, "maksimal 40 huruf")
	}
	return name
}

// CreatePlan adds a plan, optionally copying another plan's lines. The first plan becomes the
// default and is put on the current period and any later period that has none.
func (s *Service) CreatePlan(ctx context.Context, p platform.Principal, in PlanInput) (BudgetPlan, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	if err := f.Err(); err != nil {
		return BudgetPlan{}, err
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return BudgetPlan{}, err
	}
	var out BudgetPlan
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		id, _ := uuid.NewV7()
		pl, err := q.CreatePlan(ctx, findb.CreatePlanParams{ID: id, UserID: p.UserID, Name: name})
		if dbx.IsUniqueViolation(err) {
			return httpx.Validation(map[string]string{"name": "nama rencana sudah dipakai"})
		}
		if err != nil {
			return err
		}
		if in.CopyFrom != nil {
			book, err := s.loadPlans(ctx, q, p, true)
			if err != nil {
				return err
			}
			src := book.plan(*in.CopyFrom)
			if src.ID == uuid.Nil {
				return httpx.NotFound("Rencana")
			}
			for _, l := range src.Lines {
				if _, err := s.insertLine(ctx, q, pl.ID, LineInput{
					Name: &l.Name, Amount: &l.Amount, ReserveRemaining: &l.ReserveRemaining, Rollover: &l.Rollover,
					CategoryIDs: &l.CategoryIDs, TagIDs: &l.TagIDs,
				}); err != nil {
					return err
				}
			}
		}
		st, err := q.GetSettings(ctx, p.UserID)
		if err != nil {
			return err
		}
		if st.DefaultPlanID == nil || (in.IsDefault != nil && *in.IsDefault) {
			if err := s.makeDefault(ctx, q, p, cal, pl.ID); err != nil {
				return err
			}
		}
		book, err := s.loadPlans(ctx, q, p, true)
		if err != nil {
			return err
		}
		out = book.plan(pl.ID)
		return nil
	})
	return out, err
}

func (s *Service) makeDefault(ctx context.Context, q *findb.Queries, p platform.Principal, cal payCalendar, planID uuid.UUID) error {
	if err := q.SetDefaultPlan(ctx, findb.SetDefaultPlanParams{UserID: p.UserID, DefaultPlanID: &planID}); err != nil {
		return err
	}
	cur, err := s.resolvePeriod(ctx, q, p, cal, s.today(p))
	if err != nil {
		return err
	}
	return q.FillEmptyPeriodPlans(ctx, findb.FillEmptyPeriodPlansParams{UserID: p.UserID, PlanID: &planID, StartDate: cur.Start})
}

type UpdatePlanInput struct {
	Name      *string `json:"name"`
	Archived  *bool   `json:"archived"`
	IsDefault *bool   `json:"is_default"`
}

func (s *Service) UpdatePlan(ctx context.Context, p platform.Principal, id uuid.UUID, in UpdatePlanInput) (BudgetPlan, error) {
	f := httpx.Fields{}
	var name *string
	if in.Name != nil {
		n := cleanName(f, "name", *in.Name)
		name = &n
	}
	if err := f.Err(); err != nil {
		return BudgetPlan{}, err
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return BudgetPlan{}, err
	}
	var out BudgetPlan
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		st, err := q.GetSettings(ctx, p.UserID)
		if err != nil {
			return err
		}
		isDefault := st.DefaultPlanID != nil && *st.DefaultPlanID == id
		if in.Archived != nil && *in.Archived && isDefault {
			return httpx.Conflict("Rencana default tidak bisa diarsip. Jadikan rencana lain default dulu.")
		}
		_, err = q.UpdatePlan(ctx, findb.UpdatePlanParams{ID: id, UserID: p.UserID, Name: name, Archived: in.Archived})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Rencana")
		}
		if dbx.IsUniqueViolation(err) {
			return httpx.Validation(map[string]string{"name": "nama rencana sudah dipakai"})
		}
		if err != nil {
			return err
		}
		if in.IsDefault != nil && *in.IsDefault && !isDefault {
			if err := s.makeDefault(ctx, q, p, cal, id); err != nil {
				return err
			}
		}
		book, err := s.loadPlans(ctx, q, p, true)
		if err != nil {
			return err
		}
		out = book.plan(id)
		return nil
	})
	return out, err
}

func (s *Service) ListPlans(ctx context.Context, p platform.Principal, includeArchived bool) ([]BudgetPlan, error) {
	book, err := s.loadPlans(ctx, s.q, p, includeArchived)
	if err != nil {
		return nil, err
	}
	out := make([]BudgetPlan, 0, len(book.plans))
	for _, pl := range book.plans {
		out = append(out, book.view(pl))
	}
	return out, nil
}

type LineInput struct {
	Name             *string      `json:"name"`
	Amount           *int64       `json:"amount"`
	ReserveRemaining *bool        `json:"reserve_remaining"`
	Rollover         *bool        `json:"rollover"`
	SortOrder        *int32       `json:"sort_order"`
	CategoryIDs      *[]uuid.UUID `json:"category_ids"`
	TagIDs           *[]uuid.UUID `json:"tag_ids"`
}

func (in *LineInput) validate(f httpx.Fields, creating bool) {
	if in.Name != nil {
		n := cleanName(f, "name", *in.Name)
		in.Name = &n
	} else if creating {
		f.Add("name", "wajib diisi")
	}
	if creating && in.Amount == nil {
		f.Add("amount", "wajib diisi")
	}
	if in.Amount != nil && *in.Amount < 0 {
		f.Add("amount", "tidak boleh minus")
	}
}

// checkLineRefs makes sure categories are the user's expense categories and tags are the user's.
func (s *Service) checkLineRefs(ctx context.Context, q *findb.Queries, p platform.Principal, f httpx.Fields, in LineInput) error {
	if in.CategoryIDs != nil {
		for _, id := range uniq(*in.CategoryIDs) {
			c, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: id, UserID: p.UserID})
			switch {
			case dbx.IsNotFound(err):
				f.Add("category_ids", "kategori tidak ditemukan")
			case err != nil:
				return err
			case c.Kind != "expense":
				f.Add("category_ids", "hanya kategori pengeluaran")
			}
		}
	}
	if in.TagIDs != nil && len(*in.TagIDs) > 0 {
		tags := uniq(*in.TagIDs)
		n, err := s.tags.CountOwnedTags(ctx, coredb.CountOwnedTagsParams{UserID: p.UserID, Ids: tags})
		if err != nil {
			return err
		}
		if int(n) != len(tags) {
			f.Add("tag_ids", "tag tidak ditemukan")
		}
	}
	return nil
}

func (s *Service) insertLine(ctx context.Context, q *findb.Queries, planID uuid.UUID, in LineInput) (uuid.UUID, error) {
	id, _ := uuid.NewV7()
	_, err := q.CreateLine(ctx, findb.CreateLineParams{
		ID: id, PlanID: planID, Name: *in.Name, Amount: *in.Amount,
		ReserveRemaining: in.ReserveRemaining != nil && *in.ReserveRemaining,
		Rollover:         in.Rollover != nil && *in.Rollover,
	})
	if err != nil {
		return uuid.Nil, err
	}
	return id, s.setLineRefs(ctx, q, id, planID, in)
}

func (s *Service) setLineRefs(ctx context.Context, q *findb.Queries, lineID, planID uuid.UUID, in LineInput) error {
	if in.CategoryIDs != nil {
		if err := q.ClearLineCategories(ctx, lineID); err != nil {
			return err
		}
		for _, c := range uniq(*in.CategoryIDs) {
			if err := q.AddLineCategory(ctx, findb.AddLineCategoryParams{LineID: lineID, PlanID: planID, CategoryID: c}); err != nil {
				if dbx.IsUniqueViolation(err) {
					return httpx.Validation(map[string]string{"category_ids": "kategori ini sudah dipakai baris lain di rencana yang sama"})
				}
				return err
			}
		}
	}
	if in.TagIDs != nil {
		if err := q.ClearLineTags(ctx, lineID); err != nil {
			return err
		}
		for _, t := range uniq(*in.TagIDs) {
			if err := q.AddLineTag(ctx, findb.AddLineTagParams{LineID: lineID, PlanID: planID, TagID: t}); err != nil {
				if dbx.IsUniqueViolation(err) {
					return httpx.Validation(map[string]string{"tag_ids": "tag ini sudah dipakai baris lain di rencana yang sama"})
				}
				return err
			}
		}
	}
	return nil
}

func (s *Service) lineOut(ctx context.Context, q *findb.Queries, p platform.Principal, planID, lineID uuid.UUID) (BudgetLine, error) {
	book, err := s.loadPlans(ctx, q, p, true)
	if err != nil {
		return BudgetLine{}, err
	}
	for _, l := range book.lines[planID] {
		if l.ID == lineID {
			return l, nil
		}
	}
	return BudgetLine{}, httpx.NotFound("Baris anggaran")
}

func (s *Service) CreateLine(ctx context.Context, p platform.Principal, planID uuid.UUID, in LineInput) (BudgetLine, error) {
	f := httpx.Fields{}
	in.validate(f, true)
	var out BudgetLine
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if _, err := q.GetPlan(ctx, findb.GetPlanParams{ID: planID, UserID: p.UserID}); err != nil {
			if dbx.IsNotFound(err) {
				return httpx.NotFound("Rencana")
			}
			return err
		}
		if err := s.checkLineRefs(ctx, q, p, f, in); err != nil {
			return err
		}
		if err := f.Err(); err != nil {
			return err
		}
		id, err := s.insertLine(ctx, q, planID, in)
		if err != nil {
			return err
		}
		out, err = s.lineOut(ctx, q, p, planID, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateLine(ctx context.Context, p platform.Principal, id uuid.UUID, in LineInput) (BudgetLine, error) {
	f := httpx.Fields{}
	in.validate(f, false)
	var out BudgetLine
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetLine(ctx, findb.GetLineParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Baris anggaran")
		}
		if err != nil {
			return err
		}
		if err := s.checkLineRefs(ctx, q, p, f, in); err != nil {
			return err
		}
		if err := f.Err(); err != nil {
			return err
		}
		if _, err := q.UpdateLine(ctx, findb.UpdateLineParams{
			ID: id, Name: in.Name, Amount: in.Amount, ReserveRemaining: in.ReserveRemaining,
			Rollover: in.Rollover, SortOrder: in.SortOrder,
		}); err != nil {
			return err
		}
		if err := s.setLineRefs(ctx, q, id, cur.PlanID, in); err != nil {
			return err
		}
		out, err = s.lineOut(ctx, q, p, cur.PlanID, id)
		return err
	})
	return out, err
}

func (s *Service) DeleteLine(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	return dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if _, err := q.GetLine(ctx, findb.GetLineParams{ID: id, UserID: p.UserID}); err != nil {
			if dbx.IsNotFound(err) {
				return httpx.NotFound("Baris anggaran")
			}
			return err
		}
		return q.DeleteLine(ctx, id)
	})
}

// SetPeriodPlan switches which plan a period uses, e.g. Survival for a tight month.
func (s *Service) SetPeriodPlan(ctx context.Context, p platform.Principal, periodID, planID uuid.UUID) error {
	if _, err := s.q.GetPlan(ctx, findb.GetPlanParams{ID: planID, UserID: p.UserID}); err != nil {
		if dbx.IsNotFound(err) {
			return httpx.Validation(map[string]string{"plan_id": "rencana tidak ditemukan"})
		}
		return err
	}
	_, err := s.q.SetPeriodPlan(ctx, findb.SetPeriodPlanParams{ID: periodID, UserID: p.UserID, PlanID: &planID})
	if dbx.IsNotFound(err) {
		return httpx.NotFound("Periode")
	}
	return err
}
