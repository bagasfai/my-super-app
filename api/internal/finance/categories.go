package finance

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type Category struct {
	ID        uuid.UUID  `json:"id"`
	ParentID  *uuid.UUID `json:"parent_id"`
	Name      string     `json:"name"`
	Kind      string     `json:"kind"`
	SystemKey *string    `json:"system_key"`
	Icon      *string    `json:"icon"`
	Color     *string    `json:"color"`
	SortOrder int32      `json:"sort_order"`
	Archived  bool       `json:"archived"`
	Children  []Category `json:"children,omitempty"`
}

func toCategory(c findb.FinanceCategory) Category {
	return Category{
		ID: c.ID, ParentID: c.ParentID, Name: c.Name, Kind: c.Kind, SystemKey: c.SystemKey,
		Icon: c.Icon, Color: c.Color, SortOrder: c.SortOrder, Archived: c.ArchivedAt != nil,
	}
}

// ListCategories returns a two-level tree: groups with their children.
func (s *Service) ListCategories(ctx context.Context, p platform.Principal, includeArchived bool) ([]Category, error) {
	rows, err := s.q.ListCategories(ctx, findb.ListCategoriesParams{UserID: p.UserID, IncludeArchived: includeArchived})
	if err != nil {
		return nil, err
	}
	children := map[uuid.UUID][]Category{}
	for _, r := range rows {
		if r.ParentID != nil {
			children[*r.ParentID] = append(children[*r.ParentID], toCategory(r))
		}
	}
	out := []Category{}
	for _, r := range rows {
		if r.ParentID == nil {
			c := toCategory(r)
			c.Children = children[r.ID]
			out = append(out, c)
		}
	}
	return out, nil
}

func (s *Service) TopCategories(ctx context.Context, p platform.Principal, limit int32) ([]Category, error) {
	rows, err := s.q.TopCategories(ctx, findb.TopCategoriesParams{UserID: p.UserID, Limit: limit, Since: s.today(p).AddDate(0, 0, -90)})
	if err != nil {
		return nil, err
	}
	out := make([]Category, 0, limit)
	for _, r := range rows {
		out = append(out, toCategory(r))
	}
	// A new user has no history yet: fall back to the first expense categories.
	if len(out) < int(limit) {
		all, err := s.ListCategories(ctx, p, false)
		if err != nil {
			return nil, err
		}
		seen := map[uuid.UUID]bool{}
		for _, c := range out {
			seen[c.ID] = true
		}
		for _, c := range all {
			if len(out) >= int(limit) {
				break
			}
			if c.Kind == "expense" && c.SystemKey == nil && len(c.Children) == 0 && !seen[c.ID] {
				out = append(out, c)
			}
		}
	}
	return out, nil
}

type CreateCategoryInput struct {
	ParentID  *uuid.UUID `json:"parent_id"`
	Name      string     `json:"name"`
	Kind      string     `json:"kind"`
	Icon      *string    `json:"icon"`
	Color     *string    `json:"color"`
	SortOrder int32      `json:"sort_order"`
}

func (s *Service) CreateCategory(ctx context.Context, p platform.Principal, in CreateCategoryInput) (Category, error) {
	in.Name = strings.TrimSpace(in.Name)
	f := httpx.Fields{}
	if in.Name == "" {
		f.Add("name", "wajib diisi")
	}
	if in.Kind != "expense" && in.Kind != "income" {
		f.Add("kind", "harus expense atau income")
	}
	if in.ParentID != nil {
		parent, err := s.q.GetCategory(ctx, findb.GetCategoryParams{ID: *in.ParentID, UserID: p.UserID})
		switch {
		case dbx.IsNotFound(err):
			f.Add("parent_id", "grup tidak ditemukan")
		case err != nil:
			return Category{}, err
		case parent.ParentID != nil:
			f.Add("parent_id", "kategori cuma boleh 2 level")
		case parent.Kind != in.Kind:
			f.Add("parent_id", "jenis grup beda")
		}
	}
	if err := f.Err(); err != nil {
		return Category{}, err
	}
	id, _ := uuid.NewV7()
	c, err := s.q.CreateCategory(ctx, findb.CreateCategoryParams{
		ID: id, UserID: p.UserID, ParentID: in.ParentID, Name: in.Name, Kind: in.Kind,
		Icon: in.Icon, Color: in.Color, SortOrder: in.SortOrder,
	})
	if dbx.IsUniqueViolation(err) {
		return Category{}, httpx.Validation(map[string]string{"name": "nama kategori sudah ada"})
	}
	if err != nil {
		return Category{}, err
	}
	return toCategory(c), nil
}

type UpdateCategoryInput struct {
	Name      *string `json:"name"`
	Icon      *string `json:"icon"`
	Color     *string `json:"color"`
	SortOrder *int32  `json:"sort_order"`
	Archived  *bool   `json:"archived"`
}

func (s *Service) UpdateCategory(ctx context.Context, p platform.Principal, id uuid.UUID, in UpdateCategoryInput) (Category, error) {
	if in.Name != nil {
		*in.Name = strings.TrimSpace(*in.Name)
		if *in.Name == "" {
			return Category{}, httpx.Validation(map[string]string{"name": "tidak boleh kosong"})
		}
	}
	if in.Archived != nil && *in.Archived {
		cur, err := s.q.GetCategory(ctx, findb.GetCategoryParams{ID: id, UserID: p.UserID})
		if dbx.IsNotFound(err) {
			return Category{}, httpx.NotFound("Kategori")
		}
		if err != nil {
			return Category{}, err
		}
		if cur.SystemKey != nil {
			return Category{}, httpx.Conflict("Kategori sistem tidak bisa diarsip")
		}
		if err := s.noActiveChildren(ctx, p, id); err != nil {
			return Category{}, err
		}
	}
	c, err := s.q.UpdateCategory(ctx, findb.UpdateCategoryParams{
		ID: id, UserID: p.UserID, Name: in.Name, Icon: in.Icon, Color: in.Color, SortOrder: in.SortOrder, Archived: in.Archived,
	})
	if dbx.IsNotFound(err) {
		return Category{}, httpx.NotFound("Kategori")
	}
	if dbx.IsUniqueViolation(err) {
		return Category{}, httpx.Validation(map[string]string{"name": "nama kategori sudah ada"})
	}
	if err != nil {
		return Category{}, err
	}
	return toCategory(c), nil
}

func (s *Service) noActiveChildren(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	n, err := s.q.CountActiveChildren(ctx, findb.CountActiveChildrenParams{ParentID: &id, UserID: p.UserID})
	if err != nil {
		return err
	}
	if n > 0 {
		return httpx.Conflict("Grup ini masih punya sub-kategori. Hapus atau arsipkan sub-kategorinya dulu")
	}
	return nil
}

// DeleteCategory removes a category nothing points at. One that transactions, budgets, bills or
// rules still use is archived instead, so history keeps its label; archived reports which happened.
func (s *Service) DeleteCategory(ctx context.Context, p platform.Principal, id uuid.UUID) (archived bool, err error) {
	cur, err := s.q.GetCategory(ctx, findb.GetCategoryParams{ID: id, UserID: p.UserID})
	if dbx.IsNotFound(err) {
		return false, httpx.NotFound("Kategori")
	}
	if err != nil {
		return false, err
	}
	if cur.SystemKey != nil {
		return false, httpx.Conflict("Kategori sistem tidak bisa dihapus")
	}
	if err := s.noActiveChildren(ctx, p, id); err != nil {
		return false, err
	}
	_, err = s.q.DeleteCategory(ctx, findb.DeleteCategoryParams{ID: id, UserID: p.UserID})
	if err == nil {
		return false, nil
	}
	if !dbx.IsForeignKeyViolation(err) {
		return false, err
	}
	yes := true
	if _, err := s.q.UpdateCategory(ctx, findb.UpdateCategoryParams{ID: id, UserID: p.UserID, Archived: &yes}); err != nil {
		return false, err
	}
	return true, nil
}
