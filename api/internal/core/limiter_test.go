package core

import (
	"testing"
	"time"
)

func TestLoginLimiter(t *testing.T) {
	l := newLoginLimiter(3, 15*time.Minute)
	now := time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC)
	for i := 0; i < 3; i++ {
		if l.Blocked("a@x.id", now) {
			t.Fatalf("blocked after %d fails", i)
		}
		l.Fail("a@x.id", now)
	}
	if !l.Blocked("a@x.id", now) {
		t.Fatal("not blocked after 3 fails")
	}
	if l.Blocked("b@x.id", now) {
		t.Fatal("other email blocked")
	}
	if l.Blocked("a@x.id", now.Add(16*time.Minute)) {
		t.Fatal("still blocked after window")
	}
	l.Fail("a@x.id", now)
	l.Reset("a@x.id")
	if l.Blocked("a@x.id", now) {
		t.Fatal("blocked after reset")
	}
}
