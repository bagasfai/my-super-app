package finance

// SafeSpendInput holds everything the "Aman dipakai hari ini" number needs, as plain numbers.
// Bills (T), routine reserves (R), savings allocations (A) and events (E) arrive with the
// Anggaran module; until then they are zero and the formula reduces to S / H.
type SafeSpendInput struct {
	StartOfDayBalance int64 // S
	UnpaidBills       int64 // T
	RoutineReserve    int64 // R
	PlannedSavings    int64 // A
	EventReserve      int64 // E
	DaysLeft          int   // H, today included, up to the day before payday
	SpentToday        int64 // positive rupiah spent today that counts against the daily number
}

type SafeSpendResult struct {
	Daily int64 `json:"daily"`
	Spent int64 `json:"spent_today"`
	Left  int64 `json:"left_today"`
	Pool  int64 `json:"pool"`
}

// ComputeSafeSpend is pure: no database, no clock. Table tests cover it.
func ComputeSafeSpend(in SafeSpendInput) SafeSpendResult {
	pool := in.StartOfDayBalance - in.UnpaidBills - in.RoutineReserve - in.PlannedSavings - in.EventReserve
	days := max(in.DaysLeft, 1)
	daily := int64(0)
	if pool > 0 {
		daily = pool / int64(days)
	}
	return SafeSpendResult{Daily: daily, Spent: in.SpentToday, Left: daily - in.SpentToday, Pool: pool}
}
