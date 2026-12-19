package finance

import (
	"strings"
	"testing"
	"time"
)

func TestRenderICS(t *testing.T) {
	two := 2
	now := time.Date(2026, 12, 14, 8, 0, 0, 0, time.UTC)
	out := string(renderICS("Tagihan", []icsEvent{
		{UID: "a-20261205@x", Date: date(2026, 12, 5), Summary: "Listrik, Rp150.000; bulanan", RemindDaysBefore: &two},
		{UID: "b-20261231@x", Date: date(2026, 12, 31), Summary: "Internet", Description: "baris 1\nbaris 2"},
	}, now))

	for _, want := range []string{
		"BEGIN:VCALENDAR\r\n", "DTSTAMP:20261214T080000Z\r\n",
		"DTSTART;VALUE=DATE:20261205\r\n", "DTEND;VALUE=DATE:20261206\r\n",
		`SUMMARY:Listrik\, Rp150.000\; bulanan` + "\r\n", "TRIGGER:-PT39H\r\n",
		"DTEND;VALUE=DATE:20270101\r\n", `DESCRIPTION:baris 1\nbaris 2` + "\r\n", "END:VCALENDAR\r\n",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("missing %q in\n%s", want, out)
		}
	}
	if strings.Count(out, "BEGIN:VALARM") != 1 {
		t.Errorf("want one alarm, got %d", strings.Count(out, "BEGIN:VALARM"))
	}
	if strings.Contains(strings.ReplaceAll(out, "\r\n", ""), "\n") {
		t.Error("bare LF in output")
	}
}

func TestAlarmTrigger(t *testing.T) {
	for days, want := range map[int]string{0: "PT9H", 1: "-PT15H", 3: "-PT63H"} {
		if got := alarmTrigger(days); got != want {
			t.Errorf("alarmTrigger(%d) = %s, want %s", days, got, want)
		}
	}
}

func TestFoldICS(t *testing.T) {
	s := "SUMMARY:" + strings.Repeat("é", 60) // 8 + 120 octets
	got := foldICS(s)
	for i, part := range strings.Split(got, "\r\n") {
		if len(part) > 75 {
			t.Errorf("line %d is %d octets", i, len(part))
		}
		if i > 0 && !strings.HasPrefix(part, " ") {
			t.Errorf("continuation %d does not start with a space", i)
		}
	}
	if strings.ReplaceAll(got, "\r\n ", "") != s {
		t.Error("unfolding does not give the original back")
	}
}
