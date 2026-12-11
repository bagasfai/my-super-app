package finance

import "testing"

func TestComputeSafeSpend(t *testing.T) {
	tests := []struct {
		name string
		in   SafeSpendInput
		want SafeSpendResult
	}{
		{
			name: "mockup numbers",
			in:   SafeSpendInput{StartOfDayBalance: 3_992_500, UnpaidBills: 1_086_000, RoutineReserve: 420_000, DaysLeft: 17, SpentToday: 57_000},
			want: SafeSpendResult{Daily: 146_264, Spent: 57_000, Left: 89_264, Pool: 2_486_500},
		},
		{
			name: "overspent today goes negative",
			in:   SafeSpendInput{StartOfDayBalance: 100_000, DaysLeft: 10, SpentToday: 25_000},
			want: SafeSpendResult{Daily: 10_000, Spent: 25_000, Left: -15_000, Pool: 100_000},
		},
		{
			name: "bills bigger than balance gives zero daily, not negative",
			in:   SafeSpendInput{StartOfDayBalance: 50_000, UnpaidBills: 80_000, DaysLeft: 5},
			want: SafeSpendResult{Daily: 0, Spent: 0, Left: 0, Pool: -30_000},
		},
		{
			name: "payday tomorrow means one day left",
			in:   SafeSpendInput{StartOfDayBalance: 30_000, DaysLeft: 1},
			want: SafeSpendResult{Daily: 30_000, Left: 30_000, Pool: 30_000},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := ComputeSafeSpend(tt.in); got != tt.want {
				t.Errorf("got %+v, want %+v", got, tt.want)
			}
		})
	}
}
