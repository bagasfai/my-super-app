package finance

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
)

// System keys the code looks up by name. Users can rename these categories but not delete their meaning.
const (
	keySalary     = "salary"
	keyAdminFee   = "admin_fee"
	keyInterest   = "interest"
	keyAdjustment = "balance_adjustment"
)

type seedCategory struct {
	name, color, icon, systemKey string
	children                     []seedCategory
}

// Colors are palette tokens the frontend maps to pastel swatches.
var defaultExpense = []seedCategory{
	{name: "Makan & Minum", color: "rose", icon: "food"},
	{name: "Transport", color: "sky", icon: "fuel"},
	{name: "Belanja", color: "pandan", icon: "shop"},
	{name: "Laundry", color: "sky", icon: "laundry"},
	{name: "Tagihan", color: "ube", icon: "bill"},
	{name: "Hiburan & Sosial", color: "rose", icon: "fun"},
	{name: "Kesehatan", color: "pandan", icon: "health"},
	{name: "Keluarga", color: "gula", icon: "family"},
	{name: "Pendidikan", color: "ube", icon: "book"},
	{name: "Tempat Tinggal", color: "gula", icon: "home"},
	{name: "Keuangan", color: "gula", icon: "fee", children: []seedCategory{
		{name: "Biaya admin", color: "gula", icon: "fee", systemKey: keyAdminFee},
		{name: "Bunga", color: "gula", icon: "fee", systemKey: keyInterest},
		{name: "Koreksi saldo", color: "gula", icon: "adjust", systemKey: keyAdjustment},
	}},
}

var defaultIncome = []seedCategory{
	{name: "Gaji", color: "pandan", icon: "salary", systemKey: keySalary},
	{name: "Bonus", color: "pandan", icon: "bonus"},
	{name: "Pemasukan lain", color: "pandan", icon: "in"},
}

// SeedNewUser runs inside core's register transaction (see core.NewUserHook).
func SeedNewUser(ctx context.Context, tx pgx.Tx, userID uuid.UUID) error {
	q := findb.New(tx)
	if err := q.CreateSettings(ctx, userID); err != nil {
		return err
	}
	if err := seedCategories(ctx, q, userID, "expense", nil, defaultExpense); err != nil {
		return err
	}
	return seedCategories(ctx, q, userID, "income", nil, defaultIncome)
}

func seedCategories(ctx context.Context, q *findb.Queries, userID uuid.UUID, kind string, parent *uuid.UUID, list []seedCategory) error {
	for i, c := range list {
		id, err := uuid.NewV7()
		if err != nil {
			return err
		}
		var key *string
		if c.systemKey != "" {
			key = &c.systemKey
		}
		_, err = q.CreateCategory(ctx, findb.CreateCategoryParams{
			ID: id, UserID: userID, ParentID: parent, Name: c.name, Kind: kind,
			SystemKey: key, Icon: &c.icon, Color: &c.color, SortOrder: int32(i),
		})
		if err != nil {
			return err
		}
		if len(c.children) > 0 {
			if err := seedCategories(ctx, q, userID, kind, &id, c.children); err != nil {
				return err
			}
		}
	}
	return nil
}
