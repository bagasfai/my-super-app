package finance

import (
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// icsEvent is one all-day entry in a calendar feed.
type icsEvent struct {
	UID         string
	Date        time.Time
	Summary     string
	Description string
	// RemindDaysBefore adds a 09:00 reminder that many days before; nil means no reminder.
	// Kalender iPhone memakainya; Google Calendar mengabaikan pengingat dari kalender langganan.
	RemindDaysBefore *int
}

// renderICS writes an RFC 5545 calendar. Lines end in CRLF and are folded at 75 octets.
func renderICS(name string, events []icsEvent, now time.Time) []byte {
	var b strings.Builder
	line := func(s string) { b.WriteString(foldICS(s)); b.WriteString("\r\n") }
	stamp := now.UTC().Format("20060102T150405Z")

	line("BEGIN:VCALENDAR")
	line("VERSION:2.0")
	line("PRODID:-//my-super-app//Tagihan//ID")
	line("CALSCALE:GREGORIAN")
	line("METHOD:PUBLISH")
	line("X-WR-CALNAME:" + escapeICS(name))
	line("X-WR-TIMEZONE:Asia/Jakarta")
	line("REFRESH-INTERVAL;VALUE=DURATION:PT6H")
	line("X-PUBLISHED-TTL:PT6H")
	for _, e := range events {
		line("BEGIN:VEVENT")
		line("UID:" + e.UID)
		line("DTSTAMP:" + stamp)
		line("DTSTART;VALUE=DATE:" + e.Date.Format("20060102"))
		line("DTEND;VALUE=DATE:" + e.Date.AddDate(0, 0, 1).Format("20060102"))
		line("SUMMARY:" + escapeICS(e.Summary))
		if e.Description != "" {
			line("DESCRIPTION:" + escapeICS(e.Description))
		}
		line("TRANSP:TRANSPARENT")
		if e.RemindDaysBefore != nil {
			line("BEGIN:VALARM")
			line("ACTION:DISPLAY")
			line("DESCRIPTION:" + escapeICS(e.Summary))
			line("TRIGGER:" + alarmTrigger(*e.RemindDaysBefore))
			line("END:VALARM")
		}
		line("END:VEVENT")
	}
	line("END:VCALENDAR")
	return []byte(b.String())
}

// alarmTrigger is 09:00 on the day `days` before an all-day event, relative to its midnight start.
func alarmTrigger(days int) string {
	h := days*24 - 9
	if h <= 0 {
		return "PT" + strconv.Itoa(-h) + "H"
	}
	return "-PT" + strconv.Itoa(h) + "H"
}

func escapeICS(s string) string {
	r := strings.NewReplacer(`\`, `\\`, ";", `\;`, ",", `\,`, "\r\n", `\n`, "\n", `\n`)
	return r.Replace(s)
}

// foldICS breaks a content line into 75-octet pieces without splitting a UTF-8 character.
func foldICS(s string) string {
	if len(s) <= 75 {
		return s
	}
	var b strings.Builder
	limit := 75
	for len(s) > limit {
		cut := limit
		for cut > 0 && !utf8.RuneStart(s[cut]) {
			cut--
		}
		b.WriteString(s[:cut])
		b.WriteString("\r\n ")
		s = s[cut:]
		limit = 74 // the leading space of a continuation line counts
	}
	b.WriteString(s)
	return b.String()
}
