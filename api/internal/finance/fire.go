package finance

import (
	"context"
	"math"
	"net/http"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// FirePlan is what the user chose. Nil contribution or spending means "use what the data says".
type FirePlan struct {
	Age                 *int        `json:"age"`
	TargetAge           int         `json:"target_age"`
	ReturnPct           float64     `json:"return_pct"`
	InflationPct        float64     `json:"inflation_pct"`
	MonthlyContribution *int64      `json:"monthly_contribution"`
	MonthlySpend        *int64      `json:"monthly_spend"`
	ExcludeTags         []uuid.UUID `json:"exclude_tags"`
	EmergencyGoalID     *uuid.UUID  `json:"emergency_goal_id"`
	Saved               bool        `json:"saved"` // false until the first save: the page shows the defaults
}

type FireAccount struct {
	ID      uuid.UUID `json:"id"`
	Name    string    `json:"name"`
	Balance int64     `json:"balance"`
}

type FireEmergency struct {
	GoalID uuid.UUID `json:"goal_id"`
	Name   string    `json:"name"`
	Saved  int64     `json:"saved"`
	Target int64     `json:"target"`
}

// FireData is what the transactions and balances say. The math itself runs in the browser so the
// numbers follow the sliders without a round trip.
type FireData struct {
	From                  httpx.Date     `json:"from"`
	To                    httpx.Date     `json:"to"`
	Days                  int            `json:"days"`
	AvgSpend              int64          `json:"avg_spend"`
	AvgIncome             int64          `json:"avg_income"`
	SuggestedContribution int64          `json:"suggested_contribution"` // average income minus average spending, never below 0
	Invested              int64          `json:"invested"`
	Investments           []FireAccount  `json:"investments"`
	Debt                  int64          `json:"debt"`
	Debts                 []FireAccount  `json:"debts"`
	Emergency             *FireEmergency `json:"emergency"`
}

type FireView struct {
	Today httpx.Date `json:"today"`
	Plan  FirePlan   `json:"plan"`
	Data  FireData   `json:"data"`
}

func defaultFirePlan() findb.FinanceFirePlan {
	return findb.FinanceFirePlan{TargetAge: 45, ReturnBp: 800, InflationBp: 350, ExcludeTags: []uuid.UUID{}}
}

func (s *Service) Fire(ctx context.Context, p platform.Principal) (FireView, error) {
	today := s.today(p)
	row, err := s.q.GetFirePlan(ctx, p.UserID)
	saved := true
	if dbx.IsNotFound(err) {
		row, saved, err = defaultFirePlan(), false, nil
	}
	if err != nil {
		return FireView{}, err
	}
	plan := FirePlan{
		TargetAge: int(row.TargetAge), ReturnPct: float64(row.ReturnBp) / 100, InflationPct: float64(row.InflationBp) / 100,
		MonthlyContribution: row.MonthlyContribution, MonthlySpend: row.MonthlySpend, ExcludeTags: row.ExcludeTags,
		EmergencyGoalID: row.EmergencyGoalID, Saved: saved,
	}
	if plan.ExcludeTags == nil {
		plan.ExcludeTags = []uuid.UUID{}
	}
	if row.BirthYear != nil {
		age := AgeFromBirthYear(today, int(*row.BirthYear))
		plan.Age = &age
	}

	first, err := s.q.FirstActivityDate(ctx, p.UserID)
	if err != nil {
		return FireView{}, err
	}
	from, to, days := FireWindow(today, first)
	flows, err := s.q.FireFlows(ctx, findb.FireFlowsParams{UserID: p.UserID, FromDate: from, ToDate: to, ExcludeTags: plan.ExcludeTags})
	if err != nil {
		return FireView{}, err
	}
	data := FireData{
		From: httpx.NewDate(from), To: httpx.NewDate(to), Days: days,
		AvgSpend: MonthlyAverage(flows.Expense, days), AvgIncome: MonthlyAverage(flows.Income, days),
		Investments: []FireAccount{}, Debts: []FireAccount{},
	}
	data.SuggestedContribution = max(data.AvgIncome-data.AvgSpend, 0)

	accs, err := s.q.ListAccountsWithBalance(ctx, findb.ListAccountsWithBalanceParams{UserID: p.UserID})
	if err != nil {
		return FireView{}, err
	}
	for _, a := range accs {
		switch {
		case a.Kind == "investment":
			data.Invested += a.Balance
			data.Investments = append(data.Investments, FireAccount{ID: a.ID, Name: a.Name, Balance: a.Balance})
		case isLiabilityKind(a.Kind) && a.Balance < 0:
			data.Debt -= a.Balance
			data.Debts = append(data.Debts, FireAccount{ID: a.ID, Name: a.Name, Balance: -a.Balance})
		}
	}

	if plan.EmergencyGoalID != nil {
		goals, err := s.Goals(ctx, p)
		if err != nil {
			return FireView{}, err
		}
		for _, g := range goals.Goals {
			if g.ID == *plan.EmergencyGoalID {
				data.Emergency = &FireEmergency{GoalID: g.ID, Name: g.Name, Saved: g.Saved, Target: g.TargetAmount}
			}
		}
	}
	return FireView{Today: httpx.NewDate(today), Plan: plan, Data: data}, nil
}

type FireInput struct {
	Age                 *int        `json:"age"`
	TargetAge           int         `json:"target_age"`
	ReturnPct           float64     `json:"return_pct"`
	InflationPct        float64     `json:"inflation_pct"`
	MonthlyContribution *int64      `json:"monthly_contribution"`
	MonthlySpend        *int64      `json:"monthly_spend"`
	ExcludeTags         []uuid.UUID `json:"exclude_tags"`
	EmergencyGoalID     *uuid.UUID  `json:"emergency_goal_id"`
}

func (s *Service) SaveFire(ctx context.Context, p platform.Principal, in FireInput) (FireView, error) {
	f := httpx.Fields{}
	if in.Age != nil && (*in.Age < 15 || *in.Age > 90) {
		f.Add("age", "umur 15 sampai 90")
	}
	if in.TargetAge < 18 || in.TargetAge > 100 {
		f.Add("target_age", "umur pensiun 18 sampai 100")
	} else if in.Age != nil && in.TargetAge <= *in.Age {
		f.Add("target_age", "umur pensiun harus lebih dari umur sekarang")
	}
	if in.ReturnPct < 0 || in.ReturnPct > 30 {
		f.Add("return_pct", "imbal hasil 0 sampai 30%")
	}
	if in.InflationPct < 0 || in.InflationPct > 20 {
		f.Add("inflation_pct", "inflasi 0 sampai 20%")
	}
	if in.MonthlyContribution != nil && *in.MonthlyContribution < 0 {
		f.Add("monthly_contribution", "setoran tidak boleh minus")
	}
	if in.MonthlySpend != nil && *in.MonthlySpend <= 0 {
		f.Add("monthly_spend", "pengeluaran harus lebih dari 0")
	}
	tags := uniq(in.ExcludeTags)
	if tags == nil {
		tags = []uuid.UUID{}
	}
	if len(tags) > 0 {
		n, err := s.tags.CountOwnedTags(ctx, coredb.CountOwnedTagsParams{UserID: p.UserID, Ids: tags})
		if err != nil {
			return FireView{}, err
		}
		if int(n) != len(tags) {
			f.Add("exclude_tags", "tag tidak ditemukan")
		}
	}
	if in.EmergencyGoalID != nil {
		if _, err := s.q.GetGoal(ctx, findb.GetGoalParams{ID: *in.EmergencyGoalID, UserID: p.UserID}); dbx.IsNotFound(err) {
			f.Add("emergency_goal_id", "tabungan tidak ditemukan")
		} else if err != nil {
			return FireView{}, err
		}
	}
	if err := f.Err(); err != nil {
		return FireView{}, err
	}

	var birth *int16
	if in.Age != nil {
		y := int16(s.today(p).Year() - *in.Age)
		birth = &y
	}
	_, err := s.q.UpsertFirePlan(ctx, findb.UpsertFirePlanParams{
		UserID: p.UserID, BirthYear: birth, TargetAge: int16(in.TargetAge),
		ReturnBp: int32(math.Round(in.ReturnPct * 100)), InflationBp: int32(math.Round(in.InflationPct * 100)),
		MonthlyContribution: in.MonthlyContribution, MonthlySpend: in.MonthlySpend, ExcludeTags: tags, EmergencyGoalID: in.EmergencyGoalID,
	})
	if err != nil {
		return FireView{}, err
	}
	return s.Fire(ctx, p)
}

func (s *Service) handleFire(w http.ResponseWriter, r *http.Request) error {
	v, err := s.Fire(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func (s *Service) handleSaveFire(w http.ResponseWriter, r *http.Request) error {
	var in FireInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	v, err := s.SaveFire(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}
