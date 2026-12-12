package finance

import (
	"testing"

	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func TestCheckSplitSum(t *testing.T) {
	c := uuid.New()
	cases := []struct {
		name   string
		amount int64
		parts  []int64
		ok     bool
	}{
		{"no split", -350_000, nil, true},
		{"adds up", -350_000, []int64{-250_000, -100_000}, true},
		{"one part", -350_000, []int64{-350_000}, false},
		{"short", -350_000, []int64{-250_000, -50_000}, false},
		{"wrong side", -350_000, []int64{-450_000, 100_000}, false},
		{"zero part", -350_000, []int64{-350_000, 0}, false},
		{"income", 1_000_000, []int64{600_000, 400_000}, true},
	}
	for _, tc := range cases {
		var parts []SplitInput
		for _, a := range tc.parts {
			parts = append(parts, SplitInput{CategoryID: c, Amount: a})
		}
		f := httpx.Fields{}
		CheckSplitSum(f, tc.amount, parts)
		if (f.Err() == nil) != tc.ok {
			t.Errorf("%s: ok = %v, want %v (%v)", tc.name, f.Err() == nil, tc.ok, f.Err())
		}
	}
}
