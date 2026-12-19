package finance

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// System keys the code looks up by name. Users can rename these categories but not delete their meaning.
const (
	keySalary     = "salary"
	keyAdminFee   = "admin_fee"
	keyInterest   = "interest"
	keyAdjustment = "balance_adjustment"
)

type seedCategory struct {
	name, en, color, icon, systemKey string
	children                         []seedCategory
}

// Colors are palette tokens the frontend maps to pastel swatches.
var defaultExpense = []seedCategory{
	{name: "Makan & Minum", en: "Food & Drinks", color: "rose", icon: "food"},
	{name: "Transport", en: "Transport", color: "sky", icon: "fuel"},
	{name: "Belanja", en: "Shopping", color: "pandan", icon: "shop"},
	{name: "Laundry", en: "Laundry", color: "sky", icon: "laundry"},
	{name: "Tagihan", en: "Bills", color: "ube", icon: "bill"},
	{name: "Hiburan & Sosial", en: "Fun & Social", color: "rose", icon: "fun"},
	{name: "Kesehatan", en: "Health", color: "pandan", icon: "health"},
	{name: "Keluarga", en: "Family", color: "gula", icon: "family"},
	{name: "Pendidikan", en: "Education", color: "ube", icon: "book"},
	{name: "Tempat Tinggal", en: "Housing", color: "gula", icon: "home"},
	{name: "Keuangan", en: "Finance", color: "gula", icon: "fee", children: []seedCategory{
		{name: "Biaya admin", en: "Admin fees", color: "gula", icon: "fee", systemKey: keyAdminFee},
		{name: "Bunga", en: "Interest", color: "gula", icon: "fee", systemKey: keyInterest},
		{name: "Koreksi saldo", en: "Balance correction", color: "gula", icon: "adjust", systemKey: keyAdjustment},
	}},
}

var defaultIncome = []seedCategory{
	{name: "Gaji", en: "Salary", color: "pandan", icon: "salary", systemKey: keySalary},
	{name: "Bonus", en: "Bonus", color: "pandan", icon: "bonus"},
	{name: "Pemasukan lain", en: "Other income", color: "pandan", icon: "in"},
}

// SeedNewUser runs inside core's register transaction (see core.NewUserHook).
func SeedNewUser(ctx context.Context, tx pgx.Tx, userID uuid.UUID) error {
	q := findb.New(tx)
	if err := q.CreateSettings(ctx, userID); err != nil {
		return err
	}
	lang := httpx.LangFrom(ctx)
	if err := seedCategories(ctx, q, userID, lang, "expense", nil, defaultExpense); err != nil {
		return err
	}
	return seedCategories(ctx, q, userID, lang, "income", nil, defaultIncome)
}

func seedCategories(ctx context.Context, q *findb.Queries, userID uuid.UUID, lang, kind string, parent *uuid.UUID, list []seedCategory) error {
	for i, c := range list {
		id, err := uuid.NewV7()
		if err != nil {
			return err
		}
		name := c.name
		if lang == httpx.LangEN {
			name = c.en
		}
		var key *string
		if c.systemKey != "" {
			key = &c.systemKey
		}
		_, err = q.CreateCategory(ctx, findb.CreateCategoryParams{
			ID: id, UserID: userID, ParentID: parent, Name: name, Kind: kind,
			SystemKey: key, Icon: &c.icon, Color: &c.color, SortOrder: int32(i),
		})
		if err != nil {
			return err
		}
		if len(c.children) > 0 {
			if err := seedCategories(ctx, q, userID, lang, kind, &id, c.children); err != nil {
				return err
			}
		}
	}
	return nil
}
