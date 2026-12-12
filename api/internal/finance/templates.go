package finance

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type Template struct {
	ID            uuid.UUID   `json:"id"`
	Name          string      `json:"name"`
	Kind          string      `json:"kind"`
	CategoryID    uuid.UUID   `json:"category_id"`
	AccountID     *uuid.UUID  `json:"account_id"`
	DefaultAmount *int64      `json:"default_amount"`
	Note          *string     `json:"note"`
	WindowStart   *int16      `json:"window_start"` // minutes after midnight
	WindowEnd     *int16      `json:"window_end"`
	Weekdays      int16       `json:"weekdays"`
	Active        bool        `json:"active"`
	TagIDs        []uuid.UUID `json:"tag_ids"`
}

// Suggestion is a template offered on the Transaksi screen, with the account it would use.
type Suggestion struct {
	Template
	UseAccountID *uuid.UUID `json:"use_account_id"`
}

func toTemplate(t findb.FinanceTemplate, tags []uuid.UUID) Template {
	if tags == nil {
		tags = []uuid.UUID{}
	}
	return Template{
		ID: t.ID, Name: t.Name, Kind: t.Kind, CategoryID: t.CategoryID, AccountID: t.AccountID,
		DefaultAmount: t.DefaultAmount, Note: t.Note, WindowStart: t.WindowStart, WindowEnd: t.WindowEnd,
		Weekdays: t.Weekdays, Active: t.Active, TagIDs: tags,
	}
}

func (s *Service) localNow(p platform.Principal) time.Time {
	loc, err := time.LoadLocation(p.Timezone)
	if err != nil {
		loc = time.UTC
	}
	return s.clock.Now().In(loc)
}

func (s *Service) ListTemplates(ctx context.Context, p platform.Principal) ([]Template, error) {
	rows, err := s.q.ListTemplates(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	tags, err := s.q.TemplateTagsForUser(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	byTpl := map[uuid.UUID][]uuid.UUID{}
	for _, t := range tags {
		byTpl[t.TemplateID] = append(byTpl[t.TemplateID], t.TagID)
	}
	out := make([]Template, 0, len(rows))
	for _, r := range rows {
		out = append(out, toTemplate(r, byTpl[r.ID]))
	}
	return out, nil
}

// Suggestions lists the templates that fit right now and have not been used today. The account is
// the template's own, else the one last used with it, else the account of the latest expense.
func (s *Service) Suggestions(ctx context.Context, p platform.Principal, fallback *uuid.UUID) ([]Suggestion, error) {
	tpls, err := s.ListTemplates(ctx, p)
	if err != nil || len(tpls) == 0 {
		return []Suggestion{}, err
	}
	now := s.localNow(p)
	used, err := s.q.TemplatesUsedOn(ctx, findb.TemplatesUsedOnParams{UserID: p.UserID, TxnDate: s.today(p)})
	if err != nil {
		return nil, err
	}
	usedSet := map[uuid.UUID]bool{}
	for _, id := range used {
		usedSet[id] = true
	}
	lastRows, err := s.q.LastAccountPerTemplate(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	last := map[uuid.UUID]uuid.UUID{}
	for _, r := range lastRows {
		last[r.TemplateID] = r.AccountID
	}
	out := []Suggestion{}
	for _, t := range tpls {
		if !TemplateDue(t.Active, t.Weekdays, t.WindowStart, t.WindowEnd, now, usedSet[t.ID]) {
			continue
		}
		sg := Suggestion{Template: t, UseAccountID: t.AccountID}
		if sg.UseAccountID == nil {
			if a, ok := last[t.ID]; ok {
				sg.UseAccountID = &a
			} else {
				sg.UseAccountID = fallback
			}
		}
		out = append(out, sg)
	}
	return out, nil
}

type TemplateInput struct {
	Name          string      `json:"name"`
	Kind          string      `json:"kind"`
	CategoryID    uuid.UUID   `json:"category_id"`
	AccountID     *uuid.UUID  `json:"account_id"`
	DefaultAmount *int64      `json:"default_amount"`
	Note          *string     `json:"note"`
	WindowStart   *int16      `json:"window_start"`
	WindowEnd     *int16      `json:"window_end"`
	Weekdays      int16       `json:"weekdays"`
	Active        *bool       `json:"active"`
	TagIDs        []uuid.UUID `json:"tag_ids"`
}

func (s *Service) checkTemplate(ctx context.Context, q *findb.Queries, p platform.Principal, in *TemplateInput) (string, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	if in.Kind == "" {
		in.Kind = "expense"
	}
	if in.Kind != "expense" && in.Kind != "income" {
		f.Add("kind", "harus expense atau income")
	}
	if in.DefaultAmount != nil && *in.DefaultAmount <= 0 {
		in.DefaultAmount = nil
	}
	if (in.WindowStart == nil) != (in.WindowEnd == nil) {
		f.Add("window_end", "isi jam mulai dan jam selesai, atau kosongkan keduanya")
	}
	for field, v := range map[string]*int16{"window_start": in.WindowStart, "window_end": in.WindowEnd} {
		if v != nil && (*v < 0 || *v > 1439) {
			f.Add(field, "jam tidak valid")
		}
	}
	if in.Weekdays == 0 {
		in.Weekdays = 127
	}
	if in.Weekdays < 1 || in.Weekdays > 127 {
		f.Add("weekdays", "pilih minimal satu hari")
	}
	in.Note = cleanNote(in.Note)
	if in.AccountID != nil {
		if _, err := s.checkAccount(ctx, q, p, f, "account_id", in.AccountID); err != nil {
			return "", err
		}
	}
	cat, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: in.CategoryID, UserID: p.UserID})
	switch {
	case dbx.IsNotFound(err):
		f.Add("category_id", "kategori tidak ditemukan")
	case err != nil:
		return "", err
	case cat.Kind != in.Kind:
		f.Add("category_id", "kategori ini bukan untuk "+kindLabel(in.Kind))
	}
	if err := s.checkTags(ctx, p, f, in.TagIDs); err != nil {
		return "", err
	}
	return name, f.Err()
}

func (s *Service) checkTags(ctx context.Context, p platform.Principal, f httpx.Fields, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	n, err := s.tags.CountOwnedTags(ctx, coredb.CountOwnedTagsParams{UserID: p.UserID, Ids: ids})
	if err != nil {
		return err
	}
	if int(n) != len(uniq(ids)) {
		f.Add("tag_ids", "ada tag yang tidak ditemukan")
	}
	return nil
}

func setTemplateTags(ctx context.Context, q *findb.Queries, id uuid.UUID, tags []uuid.UUID) error {
	if err := q.ClearTemplateTags(ctx, id); err != nil {
		return err
	}
	for _, t := range uniq(tags) {
		if err := q.AddTemplateTag(ctx, findb.AddTemplateTagParams{TemplateID: id, TagID: t}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) CreateTemplate(ctx context.Context, p platform.Principal, in TemplateInput) (Template, error) {
	var out Template
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		name, err := s.checkTemplate(ctx, q, p, &in)
		if err != nil {
			return err
		}
		id, _ := uuid.NewV7()
		t, err := q.CreateTemplate(ctx, findb.CreateTemplateParams{
			ID: id, UserID: p.UserID, Name: name, Kind: in.Kind, CategoryID: in.CategoryID, AccountID: in.AccountID,
			DefaultAmount: in.DefaultAmount, Note: in.Note, WindowStart: in.WindowStart, WindowEnd: in.WindowEnd, Weekdays: in.Weekdays,
		})
		if err != nil {
			return err
		}
		if err := setTemplateTags(ctx, q, id, in.TagIDs); err != nil {
			return err
		}
		out = toTemplate(t, uniq(in.TagIDs))
		return nil
	})
	return out, err
}

func (s *Service) UpdateTemplate(ctx context.Context, p platform.Principal, id uuid.UUID, in TemplateInput) (Template, error) {
	var out Template
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		cur, err := q.GetTemplate(ctx, findb.GetTemplateParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return httpx.NotFound("Template")
		}
		if err != nil {
			return err
		}
		name, err := s.checkTemplate(ctx, q, p, &in)
		if err != nil {
			return err
		}
		active := cur.Active
		if in.Active != nil {
			active = *in.Active
		}
		t, err := q.UpdateTemplate(ctx, findb.UpdateTemplateParams{
			ID: id, UserID: p.UserID, Name: name, Kind: in.Kind, CategoryID: in.CategoryID, AccountID: in.AccountID,
			DefaultAmount: in.DefaultAmount, Note: in.Note, WindowStart: in.WindowStart, WindowEnd: in.WindowEnd,
			Weekdays: in.Weekdays, Active: active,
		})
		if err != nil {
			return err
		}
		if err := setTemplateTags(ctx, q, id, in.TagIDs); err != nil {
			return err
		}
		out = toTemplate(t, uniq(in.TagIDs))
		return nil
	})
	return out, err
}

func (s *Service) DeleteTemplate(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	if _, err := s.q.GetTemplate(ctx, findb.GetTemplateParams{ID: id, UserID: p.UserID}); dbx.IsNotFound(err) {
		return httpx.NotFound("Template")
	} else if err != nil {
		return err
	}
	return s.q.DeleteTemplate(ctx, findb.DeleteTemplateParams{ID: id, UserID: p.UserID})
}

// ---- Rules ----

func toRule(r findb.FinanceRule) Rule {
	out := Rule{ID: r.ID, Name: r.Name, Priority: r.Priority, Active: r.Active}
	_ = json.Unmarshal(r.Match, &out.Match)
	_ = json.Unmarshal(r.Fill, &out.Fill)
	if out.Fill.TagIDs == nil {
		out.Fill.TagIDs = []uuid.UUID{}
	}
	return out
}

func (s *Service) ListRules(ctx context.Context, p platform.Principal) ([]Rule, error) {
	rows, err := s.q.ListRules(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	out := make([]Rule, 0, len(rows))
	for _, r := range rows {
		out = append(out, toRule(r))
	}
	return out, nil
}

type RuleInput struct {
	Name     string    `json:"name"`
	Priority int32     `json:"priority"`
	Match    RuleMatch `json:"match"`
	Fill     RuleFill  `json:"fill"`
	Active   *bool     `json:"active"`
}

func (s *Service) checkRule(ctx context.Context, p platform.Principal, in *RuleInput) (string, []byte, []byte, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	m := &in.Match
	m.NoteContains = trimTo(m.NoteContains, 60)
	if m.NoteContains == "" && m.AccountID == nil && m.AmountMin == nil && m.AmountMax == nil {
		f.Add("match", "isi minimal satu syarat, misalnya kata di catatan")
	}
	if m.Kind != "" && m.Kind != "expense" && m.Kind != "income" {
		f.Add("match.kind", "harus expense atau income")
	}
	if m.AmountMin != nil && m.AmountMax != nil && *m.AmountMin > *m.AmountMax {
		f.Add("match.amount_max", "harus lebih besar dari nominal minimum")
	}
	if m.AccountID != nil {
		if _, err := s.checkAccount(ctx, s.q, p, f, "match.account_id", m.AccountID); err != nil {
			return "", nil, nil, err
		}
	}
	if in.Fill.CategoryID == nil && len(in.Fill.TagIDs) == 0 {
		f.Add("fill", "pilih kategori atau tag yang mau diisi")
	}
	if in.Fill.CategoryID != nil {
		cat, err := s.q.GetCategory(ctx, findb.GetCategoryParams{ID: *in.Fill.CategoryID, UserID: p.UserID})
		switch {
		case dbx.IsNotFound(err):
			f.Add("fill.category_id", "kategori tidak ditemukan")
		case err != nil:
			return "", nil, nil, err
		case m.Kind != "" && cat.Kind != m.Kind:
			f.Add("fill.category_id", "kategori ini bukan untuk "+kindLabel(m.Kind))
		case m.Kind == "":
			m.Kind = cat.Kind
		}
	}
	in.Fill.TagIDs = uniq(in.Fill.TagIDs)
	if err := s.checkTags(ctx, p, f, in.Fill.TagIDs); err != nil {
		return "", nil, nil, err
	}
	if err := f.Err(); err != nil {
		return "", nil, nil, err
	}
	mj, _ := json.Marshal(in.Match)
	fj, _ := json.Marshal(in.Fill)
	return name, mj, fj, nil
}

func trimTo(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		r = r[:n]
	}
	return string(r)
}

func (s *Service) CreateRule(ctx context.Context, p platform.Principal, in RuleInput) (Rule, error) {
	name, mj, fj, err := s.checkRule(ctx, p, &in)
	if err != nil {
		return Rule{}, err
	}
	id, _ := uuid.NewV7()
	r, err := s.q.CreateRule(ctx, findb.CreateRuleParams{ID: id, UserID: p.UserID, Name: name, Priority: in.Priority, Match: mj, Fill: fj})
	return toRule(r), err
}

func (s *Service) UpdateRule(ctx context.Context, p platform.Principal, id uuid.UUID, in RuleInput) (Rule, error) {
	name, mj, fj, err := s.checkRule(ctx, p, &in)
	if err != nil {
		return Rule{}, err
	}
	active := true
	if in.Active != nil {
		active = *in.Active
	}
	r, err := s.q.UpdateRule(ctx, findb.UpdateRuleParams{ID: id, UserID: p.UserID, Name: name, Priority: in.Priority, Match: mj, Fill: fj, Active: active})
	if dbx.IsNotFound(err) {
		return Rule{}, httpx.NotFound("Aturan")
	}
	return toRule(r), err
}

func (s *Service) DeleteRule(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	return s.q.DeleteRule(ctx, findb.DeleteRuleParams{ID: id, UserID: p.UserID})
}

type PrefillResult struct {
	RuleID     *uuid.UUID  `json:"rule_id"`
	RuleName   *string     `json:"rule_name"`
	CategoryID *uuid.UUID  `json:"category_id"`
	TagIDs     []uuid.UUID `json:"tag_ids"`
}

// Prefill runs the rules against what has been typed and says what to put in the form. It saves
// nothing: the form shows the result and the person still presses Simpan.
func (s *Service) Prefill(ctx context.Context, p platform.Principal, in PrefillInput) (PrefillResult, error) {
	rules, err := s.ListRules(ctx, p)
	if err != nil {
		return PrefillResult{}, err
	}
	out := PrefillResult{TagIDs: []uuid.UUID{}}
	if r := FirstMatch(rules, in); r != nil {
		out.RuleID, out.RuleName, out.CategoryID, out.TagIDs = &r.ID, &r.Name, r.Fill.CategoryID, r.Fill.TagIDs
	}
	return out, nil
}
