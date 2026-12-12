package finance

import (
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestCumulative(t *testing.T) {
	per := Period{Start: d("2026-11-30"), End: d("2026-12-04")}
	daily := map[time.Time]int64{d("2026-11-30"): 10, d("2026-12-02"): 5, d("2026-12-04"): 1}
	if got := Cumulative(daily, per, d("2027-01-01")); !reflect.DeepEqual(got, []int64{10, 10, 15, 15, 16}) {
		t.Errorf("full period = %v", got)
	}
	if got := Cumulative(daily, per, d("2026-12-02")); !reflect.DeepEqual(got, []int64{10, 10, 15}) {
		t.Errorf("stops at today = %v", got)
	}
}

func TestNormalCurve(t *testing.T) {
	got := NormalCurve([][]int64{{10, 20, 30}, {0, 40}}, 4)
	if !reflect.DeepEqual(got, []int64{5, 30, 35, 35}) {
		t.Errorf("NormalCurve = %v, want [5 30 35 35]", got)
	}
	if NormalCurve(nil, 3) != nil {
		t.Error("no earlier periods should give no curve")
	}
}

func TestRollUp(t *testing.T) {
	food, lunch, transport := uuid.New(), uuid.New(), uuid.New()
	cats := []CategoryNode{{ID: food}, {ID: lunch, ParentID: &food}, {ID: transport}}
	groups, children := RollUp(map[uuid.UUID]int64{food: 5, lunch: 20, transport: 7, uuid.Nil: 3}, cats)
	if groups[food] != 25 || groups[transport] != 7 || groups[uuid.Nil] != 3 {
		t.Errorf("groups = %v", groups)
	}
	if children[food][lunch] != 20 || len(children[transport]) != 0 {
		t.Errorf("children = %v", children)
	}
	if got := sortedByAmount(groups); got[0] != food || got[2] != uuid.Nil {
		t.Errorf("order = %v", got)
	}
}
