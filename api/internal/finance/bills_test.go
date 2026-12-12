package finance

import (
	"testing"

	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func TestUnpaidBeforePayday(t *testing.T) {
	today := d("2026-12-11")
	payday := d("2026-12-28")
	paidToday := httpx.NewDate(today)
	paidEarlier := httpx.NewDate(d("2026-12-05"))
	occ := []Occurrence{
		{DueDate: httpx.NewDate(d("2026-12-01")), Amount: 100, Status: "overdue"},
		{DueDate: httpx.NewDate(d("2026-12-05")), Amount: 200, Status: "paid", PaidOn: &paidEarlier, PaidAmount: 200},
		{DueDate: httpx.NewDate(d("2026-12-11")), Amount: 300, Status: "paid", PaidOn: &paidToday, PaidAmount: 300},
		{DueDate: httpx.NewDate(d("2026-12-20")), Amount: 400, Status: "due"},
		{DueDate: httpx.NewDate(d("2026-12-22")), Amount: 500, Status: "skipped"},
		{DueDate: httpx.NewDate(d("2027-01-05")), Amount: 600, Status: "due"},
	}
	if got := unpaidBeforePayday(occ, payday, today); got != 800 {
		t.Fatalf("T = %d, want 800 (overdue + paid today + due before payday)", got)
	}
}
