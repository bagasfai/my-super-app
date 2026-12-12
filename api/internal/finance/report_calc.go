package finance

import (
	"sort"
	"time"

	"github.com/google/uuid"
)

// Cumulative turns daily spending into a running total per day of the period. Day 0 is the
// period's first day. Days after `upto` are left out, so a current period stops at today.
func Cumulative(daily map[time.Time]int64, per Period, upto time.Time) []int64 {
	last := per.End
	if upto.Before(last) {
		last = upto
	}
	out := []int64{}
	var run int64
	for d := per.Start; !d.After(last); d = d.AddDate(0, 0, 1) {
		run += daily[d]
		out = append(out, run)
	}
	return out
}

// NormalCurve averages earlier periods' running totals day by day. Periods differ in length
// (28 to 31 days), so a shorter one holds its final total for the days it does not have.
func NormalCurve(prev [][]int64, days int) []int64 {
	if len(prev) == 0 {
		return nil
	}
	out := make([]int64, days)
	for k := range days {
		var sum int64
		for _, c := range prev {
			if len(c) == 0 {
				continue
			}
			sum += c[min(k, len(c)-1)]
		}
		out[k] = sum / int64(len(prev))
	}
	return out
}

// CategoryNode is the minimum a rollup needs to know about a category.
type CategoryNode struct {
	ID       uuid.UUID
	ParentID *uuid.UUID
}

// RollUp adds each category's total to its top-level group, keeping the children's own totals
// so a group can be opened. Totals without a category go under uuid.Nil.
func RollUp(totals map[uuid.UUID]int64, cats []CategoryNode) (groups map[uuid.UUID]int64, children map[uuid.UUID]map[uuid.UUID]int64) {
	parent := make(map[uuid.UUID]uuid.UUID, len(cats))
	for _, c := range cats {
		if c.ParentID != nil {
			parent[c.ID] = *c.ParentID
		}
	}
	groups = map[uuid.UUID]int64{}
	children = map[uuid.UUID]map[uuid.UUID]int64{}
	for id, amt := range totals {
		top, ok := parent[id]
		if !ok {
			groups[id] += amt
			continue
		}
		groups[top] += amt
		if children[top] == nil {
			children[top] = map[uuid.UUID]int64{}
		}
		children[top][id] += amt
	}
	return groups, children
}

// sortedByAmount lists map keys from the largest amount down, ties by id for a stable order.
func sortedByAmount(m map[uuid.UUID]int64) []uuid.UUID {
	ids := make([]uuid.UUID, 0, len(m))
	for id := range m {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool {
		if m[ids[i]] != m[ids[j]] {
			return m[ids[i]] > m[ids[j]]
		}
		return ids[i].String() < ids[j].String()
	})
	return ids
}
