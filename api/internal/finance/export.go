package finance

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// exportTable is one CSV in the backup. Every query takes the user id as $1.
type exportTable struct {
	file string
	sql  string
}

// ownTable dumps a table that has its own user_id column.
func ownTable(name string) exportTable {
	return exportTable{"data/" + name + ".csv", "SELECT * FROM finance." + name + " WHERE user_id = $1 ORDER BY 1"}
}

// childTable dumps a table whose rows belong to the user through a parent table.
func childTable(name, fk, parent string) exportTable {
	return exportTable{"data/" + name + ".csv",
		"SELECT c.* FROM finance." + name + " c JOIN finance." + parent + " p ON p.id = c." + fk +
			" WHERE p.user_id = $1 ORDER BY 1, 2"}
}

// backupTables is every table holding the user's data, raw, so nothing is lost. Ids are kept so
// the rows still link to each other. New tables must be added here.
var backupTables = []exportTable{
	{"data/tags.csv", "SELECT id, name, color, archived_at, created_at FROM core.tags WHERE user_id = $1 ORDER BY 1"},
	ownTable("settings"),
	ownTable("accounts"),
	ownTable("categories"),
	ownTable("merchants"),
	ownTable("transactions"),
	childTable("transaction_tags", "transaction_id", "transactions"),
	childTable("transaction_splits", "transaction_id", "transactions"),
	ownTable("budget_plans"),
	childTable("budget_lines", "plan_id", "budget_plans"),
	childTable("budget_line_categories", "plan_id", "budget_plans"),
	childTable("budget_line_tags", "plan_id", "budget_plans"),
	ownTable("periods"),
	ownTable("installments"),
	ownTable("bills"),
	childTable("bill_payments", "bill_id", "bills"),
	ownTable("templates"),
	childTable("template_tags", "template_id", "templates"),
	ownTable("rules"),
	ownTable("goals"),
	ownTable("goal_allocations"),
	ownTable("events"),
	childTable("event_lines", "event_id", "events"),
	ownTable("saved_filters"),
}

// txnSheetSQL is the readable transaction list: names instead of ids, for Excel or Sheets.
// $2 and $3 bound the dates; null means open.
const txnSheetSQL = `
SELECT t.txn_date AS "Tanggal",
       a.name AS "Akun",
       CASE t.kind WHEN 'expense' THEN 'Pengeluaran' WHEN 'income' THEN 'Pemasukan'
                   WHEN 'transfer' THEN 'Transfer' WHEN 'adjustment' THEN 'Penyesuaian saldo'
                   WHEN 'opening' THEN 'Saldo awal' ELSE t.kind END AS "Jenis",
       CASE WHEN pc.name IS NOT NULL THEN pc.name || ' / ' || c.name ELSE c.name END AS "Kategori",
       t.amount AS "Jumlah",
       t.note AS "Catatan",
       m.name AS "Merchant",
       (SELECT string_agg(g.name, ', ' ORDER BY g.name)
          FROM finance.transaction_tags tt JOIN core.tags g ON g.id = tt.tag_id
         WHERE tt.transaction_id = t.id) AS "Tag",
       (SELECT string_agg(sc.name || ' ' || s.amount, '; ' ORDER BY s.sort_order)
          FROM finance.transaction_splits s JOIN finance.categories sc ON sc.id = s.category_id
         WHERE s.transaction_id = t.id) AS "Rincian split",
       (SELECT o.name FROM finance.transactions ot JOIN finance.accounts o ON o.id = ot.account_id
         WHERE t.transfer_group_id IS NOT NULL AND ot.transfer_group_id = t.transfer_group_id
           AND ot.id <> t.id LIMIT 1) AS "Akun lawan transfer",
       t.id AS "ID"
FROM finance.transactions t
JOIN finance.accounts a ON a.id = t.account_id
LEFT JOIN finance.categories c ON c.id = t.category_id
LEFT JOIN finance.categories pc ON pc.id = c.parent_id
LEFT JOIN finance.merchants m ON m.id = t.merchant_id
WHERE t.user_id = $1
  AND ($2::date IS NULL OR t.txn_date >= $2::date)
  AND ($3::date IS NULL OR t.txn_date <= $3::date)
ORDER BY t.txn_date, t.created_at`

// txnSheetEN is the same sheet with English headers and kinds.
var txnSheetEN = strings.NewReplacer(
	`"Tanggal"`, `"Date"`, `"Akun"`, `"Account"`, `"Jenis"`, `"Type"`, `"Kategori"`, `"Category"`,
	`"Jumlah"`, `"Amount"`, `"Catatan"`, `"Note"`, `"Rincian split"`, `"Split"`, `"Akun lawan transfer"`, `"Transfer counterpart"`,
	`'Pengeluaran'`, `'Expense'`, `'Pemasukan'`, `'Income'`, `'Penyesuaian saldo'`, `'Balance adjustment'`, `'Saldo awal'`, `'Opening balance'`,
).Replace(txnSheetSQL)

func txnSheet(lang string) string {
	if lang == httpx.LangEN {
		return txnSheetEN
	}
	return txnSheetSQL
}

const backupReadmeEN = `Finance data backup, made %s.

transactions.csv
  Every transaction in a readable form: account, category and tag names, not ids.
  Amounts are in rupiah without separators. Plus = money into the account, minus = out
  (for credit cards and loans, minus = more debt).
  A transfer is two rows: out of one account, into the other.

data/
  A raw copy of every table, ids included, so it can be fully restored.
  *_id columns point to the id column in another file (for example transactions.account_id to accounts.id).
  Dates are YYYY-MM-DD, times in UTC.
`

const backupReadme = `Backup data keuangan, dibuat %s.

transaksi.csv
  Semua transaksi dalam bentuk yang enak dibaca: nama akun, kategori dan tag, bukan id.
  Jumlah dalam rupiah tanpa titik. Plus = uang masuk ke akun, minus = keluar
  (untuk kartu kredit/pinjaman, minus = utang bertambah).
  Transfer tercatat dua baris: keluar dari satu akun, masuk ke akun lawannya.

data/
  Salinan mentah setiap tabel, lengkap dengan id, supaya bisa dipulihkan utuh.
  Kolom *_id menunjuk ke kolom id di file lain (misalnya transactions.account_id ke accounts.id).
  Tanggal berformat YYYY-MM-DD, waktu dalam UTC.
`

// utf8BOM lets Excel open the readable sheet with the right encoding.
var utf8BOM = []byte{0xEF, 0xBB, 0xBF}

// writeCSV runs one query and writes its rows, with the column names as the header.
func writeCSV(ctx context.Context, tx pgx.Tx, w io.Writer, sql string, args ...any) error {
	rows, err := tx.Query(ctx, sql, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	cw := csv.NewWriter(w)
	fds := rows.FieldDescriptions()
	rec := make([]string, len(fds))
	for i, fd := range fds {
		rec[i] = fd.Name
	}
	if err := cw.Write(rec); err != nil {
		return err
	}
	for rows.Next() {
		vals, err := rows.Values()
		if err != nil {
			return err
		}
		for i, v := range vals {
			rec[i] = csvValue(v, fds[i].DataTypeOID)
		}
		if err := cw.Write(rec); err != nil {
			return err
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	cw.Flush()
	return cw.Error()
}

// csvValue writes a database value the way a person or a restore script expects to read it.
func csvValue(v any, oid uint32) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case [16]byte:
		return uuid.UUID(x).String()
	case time.Time:
		if oid == pgtype.DateOID {
			return x.Format(httpx.DateLayout)
		}
		return x.UTC().Format(time.RFC3339)
	case bool:
		return strconv.FormatBool(x)
	case int16:
		return strconv.FormatInt(int64(x), 10)
	case int32:
		return strconv.FormatInt(int64(x), 10)
	case int64:
		return strconv.FormatInt(x, 10)
	case []byte:
		return hex.EncodeToString(x)
	default:
		b, err := json.Marshal(x)
		if err != nil {
			return fmt.Sprint(x)
		}
		return string(b)
	}
}

// readSnapshot runs fn in one read-only transaction, so every file shows the same moment.
func (s *Service) readSnapshot(ctx context.Context, fn func(pgx.Tx) error) error {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	return fn(tx)
}

// Backup builds a zip with the readable transaction sheet and a raw CSV of every table.
func (s *Service) Backup(ctx context.Context, p platform.Principal) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	now := s.clock.Now()
	lang := httpx.LangFrom(ctx)
	err := s.readSnapshot(ctx, func(tx pgx.Tx) error {
		add := func(name string) (io.Writer, error) {
			return zw.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: now})
		}
		readme, readmeText, sheet := "BACA-SAYA.txt", backupReadme, "transaksi.csv"
		if lang == httpx.LangEN {
			readme, readmeText, sheet = "README.txt", backupReadmeEN, "transactions.csv"
		}
		f, err := add(readme)
		if err != nil {
			return err
		}
		fmt.Fprintf(f, readmeText, now.UTC().Format(time.RFC3339))
		if f, err = add(sheet); err != nil {
			return err
		}
		f.Write(utf8BOM)
		if err := writeCSV(ctx, tx, f, txnSheet(lang), p.UserID, nil, nil); err != nil {
			return fmt.Errorf("%s: %w", sheet, err)
		}
		for _, t := range backupTables {
			f, err := add(t.file)
			if err != nil {
				return err
			}
			if err := writeCSV(ctx, tx, f, t.sql, p.UserID); err != nil {
				return fmt.Errorf("%s: %w", t.file, err)
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// TransactionsCSV is the readable sheet alone, optionally limited to dates.
func (s *Service) TransactionsCSV(ctx context.Context, p platform.Principal, from, to *time.Time) ([]byte, error) {
	var buf bytes.Buffer
	buf.Write(utf8BOM)
	err := s.readSnapshot(ctx, func(tx pgx.Tx) error {
		return writeCSV(ctx, tx, &buf, txnSheet(httpx.LangFrom(ctx)), p.UserID, from, to)
	})
	return buf.Bytes(), err
}

func download(w http.ResponseWriter, contentType, filename string, body []byte) {
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", `attachment; filename="`+filename+`"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Write(body)
}

func (s *Service) handleBackup(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	body, err := s.Backup(r.Context(), p)
	if err != nil {
		return err
	}
	download(w, "application/zip", "backup-keuangan-"+s.today(p).Format(httpx.DateLayout)+".zip", body)
	return nil
}

func (s *Service) handleTransactionsCSV(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	var from, to *time.Time
	f := httpx.Fields{}
	for key, dst := range map[string]**time.Time{"from": &from, "to": &to} {
		if v := r.URL.Query().Get(key); v != "" {
			d, ok := httpx.ParseDate(v)
			if !ok {
				f.Add(key, "tanggal harus berformat YYYY-MM-DD")
				continue
			}
			*dst = &d
		}
	}
	if err := f.Err(); err != nil {
		return err
	}
	if from != nil && to != nil && to.Before(*from) {
		return httpx.Validation(httpx.Fields{"to": "tanggal akhir sebelum tanggal awal"})
	}
	body, err := s.TransactionsCSV(r.Context(), p, from, to)
	if err != nil {
		return err
	}
	name := "transaksi"
	if httpx.LangFrom(r.Context()) == httpx.LangEN {
		name = "transactions"
	}
	if from != nil {
		name += "-" + from.Format(httpx.DateLayout)
	}
	if to != nil {
		sep := "-sd-"
		if httpx.LangFrom(r.Context()) == httpx.LangEN {
			sep = "-to-"
		}
		name += sep + to.Format(httpx.DateLayout)
	}
	download(w, "text/csv; charset=utf-8", name+".csv", body)
	return nil
}
