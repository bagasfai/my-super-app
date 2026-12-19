package finance

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func TestCSVValue(t *testing.T) {
	id := uuid.MustParse("01930000-0000-7000-8000-000000000001")
	ts := time.Date(2026, 12, 14, 15, 4, 5, 0, time.FixedZone("WIB", 7*3600))
	cases := []struct {
		v    any
		oid  uint32
		want string
	}{
		{nil, pgtype.TextOID, ""},
		{"Kopi, susu", pgtype.TextOID, "Kopi, susu"},
		{[16]byte(id), pgtype.UUIDOID, id.String()},
		{date(2026, 12, 5), pgtype.DateOID, "2026-12-05"},
		{ts, pgtype.TimestamptzOID, "2026-12-14T08:04:05Z"},
		{int64(-150000), pgtype.Int8OID, "-150000"},
		{int16(28), pgtype.Int2OID, "28"},
		{true, pgtype.BoolOID, "true"},
		{map[string]any{"q": "kopi"}, pgtype.JSONBOID, `{"q":"kopi"}`},
	}
	for _, c := range cases {
		if got := csvValue(c.v, c.oid); got != c.want {
			t.Errorf("csvValue(%v) = %q, want %q", c.v, got, c.want)
		}
	}
}

func TestBackupTablesAreUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, tb := range backupTables {
		if seen[tb.file] {
			t.Errorf("duplicate file %s", tb.file)
		}
		seen[tb.file] = true
	}
}
