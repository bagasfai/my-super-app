package finance

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// The feed covers recent history (so a paid bill shows as paid) and a year ahead.
const (
	feedBackDays  = 90
	feedAheadDays = 365
)

// BillsFeed is the state of the secret calendar link. Path is relative to the app's origin.
type BillsFeed struct {
	Path          *string    `json:"path"`
	CreatedAt     *time.Time `json:"created_at"`
	LastFetchedAt *time.Time `json:"last_fetched_at"`
}

func feedPath(token string) string { return "/api/v1/cal/" + token + ".ics" }

func newFeedToken() (string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

// PublicRoutes need no session: calendar apps fetch the feed with only the token in the URL.
func (s *Service) PublicRoutes(r chi.Router) {
	r.Method(http.MethodGet, "/cal/{file}", httpx.Handler(s.handleBillsICS))
}

func (s *Service) handleGetFeed(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	f, err := s.q.GetBillsFeed(r.Context(), p.UserID)
	if dbx.IsNotFound(err) {
		httpx.JSON(w, http.StatusOK, BillsFeed{})
		return nil
	}
	if err != nil {
		return err
	}
	path := feedPath(f.Token)
	httpx.JSON(w, http.StatusOK, BillsFeed{Path: &path, CreatedAt: &f.CreatedAt, LastFetchedAt: f.LastFetchedAt})
	return nil
}

// handleCreateFeed makes the link, or replaces it: the old link stops working at once.
func (s *Service) handleCreateFeed(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	token, err := newFeedToken()
	if err != nil {
		return err
	}
	id, _ := uuid.NewV7()
	f, err := s.q.UpsertBillsFeed(r.Context(), findb.UpsertBillsFeedParams{ID: id, UserID: p.UserID, Token: token})
	if err != nil {
		return err
	}
	path := feedPath(f.Token)
	httpx.JSON(w, http.StatusOK, BillsFeed{Path: &path, CreatedAt: &f.CreatedAt, LastFetchedAt: f.LastFetchedAt})
	return nil
}

func (s *Service) handleDeleteFeed(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	if err := s.q.DeleteBillsFeed(r.Context(), p.UserID); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleBillsICS(w http.ResponseWriter, r *http.Request) error {
	token, ok := strings.CutSuffix(chi.URLParam(r, "file"), ".ics")
	if !ok || len(token) < 32 {
		return httpx.NotFound("Kalender")
	}
	owner, err := s.q.TouchFeedByToken(r.Context(), token)
	if dbx.IsNotFound(err) {
		return httpx.NotFound("Kalender")
	}
	if err != nil {
		return err
	}
	body, err := s.BillsICS(httpx.WithLang(r.Context(), owner.Language), platform.Principal{UserID: owner.UserID, Timezone: owner.Timezone})
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	w.Header().Set("Content-Disposition", `inline; filename="tagihan.ics"`)
	w.Header().Set("Cache-Control", "private, max-age=900")
	w.Header().Set("X-Robots-Tag", "noindex")
	w.Write(body)
	return nil
}

// BillsICS renders every bill due date from feedBackDays ago to a year ahead.
func (s *Service) BillsICS(ctx context.Context, p platform.Principal) ([]byte, error) {
	bk, err := s.loadBills(ctx, s.q, p, false)
	if err != nil {
		return nil, err
	}
	today := s.today(p)
	occ, err := s.occurrences(ctx, s.q, p, bk, today.AddDate(0, 0, -feedBackDays), today.AddDate(0, 0, feedAheadDays), today, today)
	if err != nil {
		return nil, err
	}
	lang := httpx.LangFrom(ctx)
	return renderICS(httpx.Translate(lang, "Tagihan"), billFeedEvents(occ, bk, lang), s.clock.Now()), nil
}

func billFeedEvents(occ []Occurrence, bk billBook, lang string) []icsEvent {
	tr := func(s string) string { return httpx.Translate(lang, s) }
	rp := func(v int64) string {
		if lang == httpx.LangEN {
			return strings.ReplaceAll(rupiah(v), ".", ",")
		}
		return rupiah(v)
	}
	bills := make(map[uuid.UUID]findb.FinanceBill, len(bk.bills))
	for _, b := range bk.bills {
		bills[b.ID] = b
	}
	out := make([]icsEvent, 0, len(occ))
	for _, o := range occ {
		b := bills[o.BillID]
		title := o.Name
		if o.InstallmentOf > 0 {
			title += " (" + strconv.Itoa(o.InstallmentNo) + "/" + strconv.Itoa(o.InstallmentOf) + ")"
		}
		var desc []string
		switch {
		case o.Status == "paid":
			title = "✓ " + title + " Rp" + rp(o.PaidAmount)
			if o.PaidOn != nil {
				desc = append(desc, tr("Lunas tanggal ")+tanggal(lang, o.PaidOn.Time)+".")
			}
		case o.Status == "skipped":
			title += tr(" (dilewati)")
		case o.Estimate && o.Amount == 0:
			title += tr(", jumlah menyusul")
			desc = append(desc, tr("Jumlahnya muncul setelah ada transaksi kartu di statement ini."))
		case o.Estimate:
			title += " ±Rp" + rp(o.Amount)
			desc = append(desc, tr("Perkiraan dari transaksi kartu sejauh ini; statement belum tutup."))
		default:
			title += " Rp" + rp(o.Amount)
		}
		if o.Status == "overdue" {
			desc = append(desc, tr("Sudah lewat jatuh tempo dan belum ditandai lunas."))
		}
		if o.AccountID != nil && o.Status != "paid" {
			if a, ok := bk.accounts[*o.AccountID]; ok {
				desc = append(desc, tr("Bayar dari "+a.Name)+".")
			}
		}
		e := icsEvent{
			UID:     o.BillID.String() + "-" + o.DueDate.Format("20060102") + "@my-super-app",
			Date:    o.DueDate.Time,
			Summary: title, Description: strings.Join(desc, "\n"),
		}
		if o.Status == "due" {
			n := int(b.RemindDaysBefore)
			e.RemindDaysBefore = &n
		}
		out = append(out, e)
	}
	return out
}

var bulan = [...]string{"Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"}

func tanggal(lang string, t time.Time) string {
	if lang == httpx.LangEN {
		return t.Format("Jan 2, 2006")
	}
	return strconv.Itoa(t.Day()) + " " + bulan[t.Month()-1] + " " + strconv.Itoa(t.Year())
}
