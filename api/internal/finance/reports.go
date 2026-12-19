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
	reportHistory = 6 // periods in the cash-flow chart, the selected one included
	normalWindow  = 3 // earlier periods averaged into "biasanya"
	topExpenses   = 5
)

type CashFlowPoint struct {
	Start   httpx.Date `json:"start"`
	End     httpx.Date `json:"end"`
	Income  int64      `json:"income"`
	Expense int64      `json:"expense"`
	Partial bool       `json:"partial"` // still running, or started before the first transaction
}

type ReportCategory struct {
	ID       *uuid.UUID       `json:"id"` // null: transactions without a category
	Name     string           `json:"name"`
	Color    *string          `json:"color"`
	Amount   int64            `json:"amount"`
	Normal   int64            `json:"normal"` // average of earlier periods up to the same day
	Children []ReportCategory `json:"children,omitempty"`
}

type TopExpense struct {
	ID            uuid.UUID  `json:"id"`
	TxnDate       httpx.Date `json:"txn_date"`
	Amount        int64      `json:"amount"`
	Note          *string    `json:"note"`
	CategoryName  *string    `json:"category_name"`
	CategoryColor *string    `json:"category_color"`
	AccountName   string     `json:"account_name"`
	MerchantName  *string    `json:"merchant_name"`
	SliceNo       int        `json:"slice_no,omitempty"` // a card instalment: this month's slice of slice_of; a split: which part
	SliceOf       int        `json:"slice_of,omitempty"`
	Line          string     `json:"line"` // purchase, or the interest / admin fee of a card instalment
}

type ReportView struct {
	Today         httpx.Date       `json:"today"`
	Period        PeriodView       `json:"period"`
	Day           int              `json:"day"`  // days of the period counted so far
	Days          int              `json:"days"` // length of the period
	Expense       int64            `json:"expense"`
	Income        int64            `json:"income"`
	NormalToDate  int64            `json:"normal_to_date"` // usual spending by this day, 0 without history
	NormalPeriods int              `json:"normal_periods"`
	Curve         []int64          `json:"curve"`        // running spending this period, one per day so far
	NormalCurve   []int64          `json:"normal_curve"` // usual running spending, one per day of the period
	CashFlow      []CashFlowPoint  `json:"cash_flow"`
	Categories    []ReportCategory `json:"categories"`
	IncomeSources []ReportCategory `json:"income_sources"`
	Top           []TopExpense     `json:"top"`
}

type catInfo struct {
	byID   map[uuid.UUID]findb.FinanceCategory
	nodes  []CategoryNode
	noName string
}

func (s *Service) loadCatInfo(ctx context.Context, p platform.Principal) (catInfo, error) {
	cats, err := s.q.ListCategories(ctx, findb.ListCategoriesParams{UserID: p.UserID, IncludeArchived: true})
	if err != nil {
		return catInfo{}, err
	}
	ci := catInfo{byID: make(map[uuid.UUID]findb.FinanceCategory, len(cats)), noName: httpx.T(ctx, "Tanpa kategori")}
	for _, c := range cats {
		ci.byID[c.ID] = c
		ci.nodes = append(ci.nodes, CategoryNode{ID: c.ID, ParentID: c.ParentID})
	}
	return ci, nil
}

func (ci catInfo) named(id uuid.UUID, amount int64) ReportCategory {
	if id == uuid.Nil {
		return ReportCategory{Name: ci.noName, Amount: amount}
	}
	c := ci.byID[id]
	return ReportCategory{ID: &id, Name: c.Name, Color: c.Color, Amount: amount}
}

// totalsByKind sums a period's rows per category for one kind, as positive rupiah.
func (s *Service) totalsByKind(ctx context.Context, p platform.Principal, from, to time.Time, exclude []uuid.UUID, kind string) (map[uuid.UUID]int64, error) {
	rows, err := s.q.ReportCategoryTotals(ctx, findb.ReportCategoryTotalsParams{UserID: p.UserID, FromDate: from, ToDate: to, ExcludeTags: exclude})
	if err != nil {
		return nil, err
	}
	out := map[uuid.UUID]int64{}
	for _, r := range rows {
		if r.Kind != kind {
			continue
		}
		id := uuid.Nil
		if r.CategoryID != nil {
			id = *r.CategoryID
		}
		amt := r.Total
		if kind == "expense" {
			amt = -amt
		}
		out[id] += amt
	}
	return out, nil
}

// Reports is the Laporan screen for one payday period: where the money went, how that compares
// with the usual pace of the last few periods, and the cash flow of recent periods.
func (s *Service) Reports(ctx context.Context, p platform.Principal, around *httpx.Date, exclude []uuid.UUID) (ReportView, error) {
	if exclude == nil {
		exclude = []uuid.UUID{}
	}
	pv, err := s.PeriodAt(ctx, p, around)
	if err != nil {
		return ReportView{}, err
	}
	cal, err := s.payCalendar(ctx, p)
	if err != nil {
		return ReportView{}, err
	}
	today := s.today(p)
	sel := Period{Start: pv.Start.Time, End: pv.End.Time}
	periods := []Period{sel} // newest first
	for len(periods) < reportHistory {
		rp, err := s.resolvePeriod(ctx, s.q, p, cal, periods[len(periods)-1].Start.AddDate(0, 0, -1))
		if err != nil {
			return ReportView{}, err
		}
		periods = append(periods, rp.Period)
	}
	earliest, err := s.q.EarliestTxnDate(ctx, p.UserID)
	if dbx.IsNotFound(err) {
		earliest = today
	} else if err != nil {
		return ReportView{}, err
	}

	daily, err := s.q.ReportDaily(ctx, findb.ReportDailyParams{UserID: p.UserID, FromDate: periods[len(periods)-1].Start, ToDate: sel.End, ExcludeTags: exclude})
	if err != nil {
		return ReportView{}, err
	}
	spent := map[time.Time]int64{}
	earned := map[time.Time]int64{}
	for _, r := range daily {
		spent[r.TxnDate] += r.Expense
		earned[r.TxnDate] += r.Income
	}

	v := ReportView{Today: httpx.NewDate(today), Period: pv, Days: sel.Days(), CashFlow: []CashFlowPoint{},
		Categories: []ReportCategory{}, IncomeSources: []ReportCategory{}, Top: []TopExpense{}}
	upto := sel.End
	if today.Before(upto) {
		upto = today
	}
	v.Day = daysBetween(sel.Start, upto) + 1

	// Cash flow, oldest first. Periods that ended before the first transaction are left out.
	for i := len(periods) - 1; i >= 0; i-- {
		per := periods[i]
		if per.End.Before(earliest) {
			continue
		}
		pt := CashFlowPoint{Start: httpx.NewDate(per.Start), End: httpx.NewDate(per.End), Partial: per.Start.Before(earliest) || per.End.After(today)}
		for d := per.Start; !d.After(per.End); d = d.AddDate(0, 0, 1) {
			pt.Income += earned[d]
			pt.Expense += spent[d]
		}
		v.CashFlow = append(v.CashFlow, pt)
	}

	// The usual pace: whole earlier periods that started on or after the first transaction.
	var history []Period
	for _, per := range periods[1:] {
		if len(history) == normalWindow || per.Start.Before(earliest) {
			break
		}
		history = append(history, per)
	}
	v.Curve = Cumulative(spent, sel, upto)
	if n := len(v.Curve); n > 0 {
		v.Expense = v.Curve[n-1]
	}
	for d := sel.Start; !d.After(upto); d = d.AddDate(0, 0, 1) {
		v.Income += earned[d]
	}
	var curves [][]int64
	for _, per := range history {
		curves = append(curves, Cumulative(spent, per, per.End))
	}
	v.NormalCurve = NormalCurve(curves, v.Days)
	v.NormalPeriods = len(history)
	if len(v.NormalCurve) >= v.Day && v.Day > 0 {
		v.NormalToDate = v.NormalCurve[v.Day-1]
	}

	ci, err := s.loadCatInfo(ctx, p)
	if err != nil {
		return ReportView{}, err
	}
	cur, err := s.totalsByKind(ctx, p, sel.Start, upto, exclude, "expense")
	if err != nil {
		return ReportView{}, err
	}
	groups, children := RollUp(cur, ci.nodes)
	normalGroups := map[uuid.UUID]int64{}
	for _, per := range history {
		to := per.Start.AddDate(0, 0, v.Day-1)
		if to.After(per.End) || !pv.IsCurrent {
			to = per.End
		}
		t, err := s.totalsByKind(ctx, p, per.Start, to, exclude, "expense")
		if err != nil {
			return ReportView{}, err
		}
		g, _ := RollUp(t, ci.nodes)
		for id, amt := range g {
			normalGroups[id] += amt
			if _, ok := groups[id]; !ok {
				groups[id] = 0
			}
		}
	}
	for _, id := range sortedByAmount(groups) {
		rc := ci.named(id, groups[id])
		if len(history) > 0 {
			rc.Normal = normalGroups[id] / int64(len(history))
		}
		if rc.Amount == 0 && rc.Normal == 0 {
			continue
		}
		for _, ch := range sortedByAmount(children[id]) {
			rc.Children = append(rc.Children, ci.named(ch, children[id][ch]))
		}
		v.Categories = append(v.Categories, rc)
	}

	inc, err := s.totalsByKind(ctx, p, sel.Start, upto, exclude, "income")
	if err != nil {
		return ReportView{}, err
	}
	ig, _ := RollUp(inc, ci.nodes)
	for _, id := range sortedByAmount(ig) {
		v.IncomeSources = append(v.IncomeSources, ci.named(id, ig[id]))
	}

	top, err := s.q.ReportTopExpenses(ctx, findb.ReportTopExpensesParams{UserID: p.UserID, FromDate: sel.Start, ToDate: upto, ExcludeTags: exclude, MaxRows: topExpenses})
	if err != nil {
		return ReportView{}, err
	}
	for _, t := range top {
		te := TopExpense{ID: t.ID, TxnDate: httpx.NewDate(t.TxnDate), Amount: -t.Amount, Note: t.Note, AccountName: t.AccountName, MerchantName: t.MerchantName, Line: t.Line}
		te.SliceNo = int(t.SliceNo)
		if t.SliceOf > 1 {
			te.SliceOf = int(t.SliceOf)
		}
		if t.CategoryID != nil {
			c := ci.byID[*t.CategoryID]
			te.CategoryName, te.CategoryColor = &c.Name, c.Color
			if c.ParentID != nil {
				if pc, ok := ci.byID[*c.ParentID]; ok && c.Color == nil {
					te.CategoryColor = pc.Color
				}
			}
		}
		v.Top = append(v.Top, te)
	}
	return v, nil
}
