package finance

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// searchAmount reads "50.000", "Rp 50000" or "50,000" as a whole-rupiah amount, so typing a
// price in the search box finds the transaction with that amount. Anything else is not an amount.
func searchAmount(q *string) *int64 {
	if q == nil {
		return nil
	}
	s := strings.ToLower(strings.TrimSpace(*q))
	s = strings.TrimPrefix(s, "rp")
	s = strings.NewReplacer(".", "", ",", "", " ", "").Replace(s)
	if s == "" || len(s) > 15 {
		return nil
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n <= 0 {
		return nil
	}
	return &n
}

func nonNilIDs(ids []uuid.UUID) []uuid.UUID {
	if ids == nil {
		return []uuid.UUID{}
	}
	return ids
}

// parseIDList reads "id1,id2" from a query value.
func parseIDList(raw string) ([]uuid.UUID, bool) {
	var out []uuid.UUID
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		id, err := uuid.Parse(part)
		if err != nil {
			return nil, false
		}
		out = append(out, id)
	}
	return out, true
}

var txnKinds = map[string]bool{"expense": true, "income": true, "transfer": true}

// TxnTotals sums what a filter shows. Transfers move money between your own accounts, so they
// count toward Count but not toward In or Out.
type TxnTotals struct {
	Count int   `json:"count"`
	In    int64 `json:"in"`
	Out   int64 `json:"out"`
}

func (s *Service) SumTransactions(ctx context.Context, p platform.Principal, f TxnFilter) (TxnTotals, error) {
	r, err := s.q.SumTransactions(ctx, findb.SumTransactionsParams{
		UserID: p.UserID, FromDate: f.From, ToDate: f.To, AccountID: f.AccountID, EventID: f.EventID, CategoryID: f.CategoryID,
		Q: f.Q, QAmount: searchAmount(f.Q), Kind: f.Kind, TagIds: nonNilIDs(f.TagIDs), ExcludeTagIds: nonNilIDs(f.ExcludeTag),
		CollapseTransfers: f.AccountID == nil,
	})
	if err != nil {
		return TxnTotals{}, err
	}
	return TxnTotals{Count: int(r.Count), In: r.MoneyIn, Out: r.MoneyOut}, nil
}

// FilterParams is what a saved filter remembers. Dates are left out on purpose: a saved filter
// runs on the period being viewed, or on all time when Scope is "all".
type FilterParams struct {
	Q             string      `json:"q"`
	AccountID     *uuid.UUID  `json:"account_id"`
	CategoryID    *uuid.UUID  `json:"category_id"`
	Kind          string      `json:"kind"`
	TagIDs        []uuid.UUID `json:"tag_ids"`
	ExcludeTagIDs []uuid.UUID `json:"exclude_tag_ids"`
	Scope         string      `json:"scope"` // period | all
}

type SavedFilter struct {
	ID     uuid.UUID    `json:"id"`
	Name   string       `json:"name"`
	Params FilterParams `json:"params"`
}

type SavedFilterInput struct {
	Name   string       `json:"name"`
	Params FilterParams `json:"params"`
}

func toSavedFilter(r findb.FinanceSavedFilter) SavedFilter {
	out := SavedFilter{ID: r.ID, Name: r.Name}
	_ = json.Unmarshal(r.Params, &out.Params)
	fixParams(&out.Params)
	return out
}

func fixParams(p *FilterParams) {
	p.TagIDs = uniq(nonNilIDs(p.TagIDs))
	p.ExcludeTagIDs = uniq(nonNilIDs(p.ExcludeTagIDs))
	if p.Scope != "all" {
		p.Scope = "period"
	}
}

func (s *Service) checkSavedFilter(ctx context.Context, p platform.Principal, in *SavedFilterInput) (string, []byte, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	fp := &in.Params
	fp.Q = trimTo(strings.TrimSpace(fp.Q), 60)
	if fp.Kind != "" && !txnKinds[fp.Kind] {
		f.Add("params.kind", "harus expense, income, atau transfer")
	}
	if fp.Scope != "" && fp.Scope != "period" && fp.Scope != "all" {
		f.Add("params.scope", "harus period atau all")
	}
	fixParams(fp)
	if err := s.checkTags(ctx, p, f, append(append([]uuid.UUID{}, fp.TagIDs...), fp.ExcludeTagIDs...)); err != nil {
		return "", nil, err
	}
	for _, a := range fp.TagIDs {
		for _, b := range fp.ExcludeTagIDs {
			if a == b {
				f.Add("params.exclude_tag_ids", "tag yang sama tidak bisa dipilih dan dikecualikan sekaligus")
			}
		}
	}
	if fp.Q == "" && fp.AccountID == nil && fp.CategoryID == nil && fp.Kind == "" && len(fp.TagIDs) == 0 && len(fp.ExcludeTagIDs) == 0 {
		f.Add("params", "filternya masih kosong")
	}
	if err := f.Err(); err != nil {
		return "", nil, err
	}
	b, err := json.Marshal(fp)
	return name, b, err
}

func (s *Service) ListSavedFilters(ctx context.Context, p platform.Principal) ([]SavedFilter, error) {
	rows, err := s.q.ListSavedFilters(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	out := make([]SavedFilter, 0, len(rows))
	for _, r := range rows {
		out = append(out, toSavedFilter(r))
	}
	return out, nil
}

func (s *Service) CreateSavedFilter(ctx context.Context, p platform.Principal, in SavedFilterInput) (SavedFilter, error) {
	name, params, err := s.checkSavedFilter(ctx, p, &in)
	if err != nil {
		return SavedFilter{}, err
	}
	id, _ := uuid.NewV7()
	r, err := s.q.CreateSavedFilter(ctx, findb.CreateSavedFilterParams{ID: id, UserID: p.UserID, Name: name, Params: params})
	if err != nil {
		return SavedFilter{}, err
	}
	return toSavedFilter(r), nil
}

func (s *Service) UpdateSavedFilter(ctx context.Context, p platform.Principal, id uuid.UUID, in SavedFilterInput) (SavedFilter, error) {
	name, params, err := s.checkSavedFilter(ctx, p, &in)
	if err != nil {
		return SavedFilter{}, err
	}
	r, err := s.q.UpdateSavedFilter(ctx, findb.UpdateSavedFilterParams{ID: id, UserID: p.UserID, Name: name, Params: params})
	if err != nil {
		if dbx.IsNotFound(err) {
			return SavedFilter{}, httpx.NotFound("Filter")
		}
		return SavedFilter{}, err
	}
	return toSavedFilter(r), nil
}

func (s *Service) DeleteSavedFilter(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	n, err := s.q.DeleteSavedFilter(ctx, findb.DeleteSavedFilterParams{ID: id, UserID: p.UserID})
	if err != nil {
		return err
	}
	if n == 0 {
		return httpx.NotFound("Filter")
	}
	return nil
}
