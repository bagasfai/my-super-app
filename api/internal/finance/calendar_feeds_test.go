package finance

import (
	"testing"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func TestBillFeedEvents(t *testing.T) {
	bill, acc := uuid.New(), uuid.New()
	bk := billBook{
		bills:    []findb.FinanceBill{{ID: bill, Name: "Listrik", RemindDaysBefore: 2}},
		accounts: map[uuid.UUID]findb.ListAccountsWithBalanceRow{acc: {ID: acc, Name: "BCA"}},
	}
	paidOn := httpx.NewDate(date(2026, 11, 4))
	occ := []Occurrence{
		{BillID: bill, Name: "Listrik", DueDate: httpx.NewDate(date(2026, 11, 5)), Amount: 150000, Status: "paid", PaidOn: &paidOn, PaidAmount: 152500, AccountID: &acc},
		{BillID: bill, Name: "Listrik", DueDate: httpx.NewDate(date(2026, 12, 5)), Amount: 150000, Status: "overdue", AccountID: &acc},
		{BillID: bill, Name: "Listrik", DueDate: httpx.NewDate(date(2027, 1, 5)), Amount: 150000, Status: "due", AccountID: &acc},
		{BillID: bill, Name: "Mandiri", DueDate: httpx.NewDate(date(2027, 2, 2)), Status: "due", Estimate: true},
		{BillID: bill, Name: "Motor", DueDate: httpx.NewDate(date(2027, 1, 10)), Amount: 900000, Status: "due", InstallmentNo: 3, InstallmentOf: 12},
	}
	ev := billFeedEvents(occ, bk, httpx.LangID)
	want := []string{"✓ Listrik Rp152.500", "Listrik Rp150.000", "Listrik Rp150.000", "Mandiri, jumlah menyusul", "Motor (3/12) Rp900.000"}
	for i, w := range want {
		if ev[i].Summary != w {
			t.Errorf("event %d summary = %q, want %q", i, ev[i].Summary, w)
		}
	}
	if ev[0].Description != "Lunas tanggal 4 Nov 2026." {
		t.Errorf("paid description = %q", ev[0].Description)
	}
	if ev[1].RemindDaysBefore != nil || ev[0].RemindDaysBefore != nil {
		t.Error("paid and overdue bills must not remind")
	}
	if ev[2].RemindDaysBefore == nil || *ev[2].RemindDaysBefore != 2 {
		t.Error("a due bill reminds remind_days_before ahead")
	}
	if ev[1].Description != "Sudah lewat jatuh tempo dan belum ditandai lunas.\nBayar dari BCA." {
		t.Errorf("overdue description = %q", ev[1].Description)
	}
	if ev[2].UID != bill.String()+"-20270105@my-super-app" {
		t.Errorf("uid = %s", ev[2].UID)
	}
}

func TestBillFeedEventsEnglish(t *testing.T) {
	bill, acc := uuid.New(), uuid.New()
	bk := billBook{
		bills:    []findb.FinanceBill{{ID: bill, Name: "Power", RemindDaysBefore: 2}},
		accounts: map[uuid.UUID]findb.ListAccountsWithBalanceRow{acc: {ID: acc, Name: "BCA"}},
	}
	paidOn := httpx.NewDate(date(2026, 11, 4))
	occ := []Occurrence{
		{BillID: bill, Name: "Power", DueDate: httpx.NewDate(date(2026, 11, 5)), Amount: 150000, Status: "paid", PaidOn: &paidOn, PaidAmount: 152500, AccountID: &acc},
		{BillID: bill, Name: "Power", DueDate: httpx.NewDate(date(2026, 12, 5)), Amount: 150000, Status: "overdue", AccountID: &acc},
		{BillID: bill, Name: "Card", DueDate: httpx.NewDate(date(2027, 2, 2)), Status: "due", Estimate: true},
	}
	ev := billFeedEvents(occ, bk, httpx.LangEN)
	if ev[0].Summary != "✓ Power Rp152,500" || ev[0].Description != "Paid on Nov 4, 2026." {
		t.Errorf("paid = %q / %q", ev[0].Summary, ev[0].Description)
	}
	if ev[1].Description != "Past due and not marked as paid.\nPay from BCA." {
		t.Errorf("overdue description = %q", ev[1].Description)
	}
	if ev[2].Summary != "Card, amount to follow" {
		t.Errorf("estimate summary = %q", ev[2].Summary)
	}
}
