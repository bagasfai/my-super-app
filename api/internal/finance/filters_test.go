package finance

import "testing"

func TestSearchAmount(t *testing.T) {
	cases := map[string]int64{"50000": 50000, "50.000": 50000, "Rp 25.500": 25500, "rp12,000": 12000, " 7 ": 7}
	for in, want := range cases {
		s := in
		got := searchAmount(&s)
		if got == nil || *got != want {
			t.Errorf("searchAmount(%q) = %v, want %d", in, got, want)
		}
	}
	for _, in := range []string{"", "kopi", "rp", "-5", "0", "12a", "1234567890123456"} {
		s := in
		if got := searchAmount(&s); got != nil {
			t.Errorf("searchAmount(%q) = %d, want nil", in, *got)
		}
	}
	if searchAmount(nil) != nil {
		t.Error("nil q should give nil")
	}
}

func TestParseIDList(t *testing.T) {
	ids, ok := parseIDList("0193b6a0-0000-7000-8000-000000000001, 0193b6a0-0000-7000-8000-000000000002,")
	if !ok || len(ids) != 2 {
		t.Fatalf("got %v %v", ids, ok)
	}
	if _, ok := parseIDList("abc"); ok {
		t.Error("bad id should fail")
	}
}

func TestFixParams(t *testing.T) {
	p := FilterParams{Scope: "weird"}
	fixParams(&p)
	if p.Scope != "period" || p.TagIDs == nil || p.ExcludeTagIDs == nil {
		t.Errorf("got %+v", p)
	}
}
