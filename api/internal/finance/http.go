package finance

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

// Routes are mounted at /api/v1/finance behind RequireAuth.
func (s *Service) Routes(r chi.Router) {
	h := func(fn httpx.Handler) http.Handler { return fn }

	r.Method(http.MethodGet, "/home", h(s.handleHome))
	r.Method(http.MethodGet, "/safe-to-spend", h(s.handleSafeToSpend))
	r.Method(http.MethodGet, "/periods", h(s.handlePeriods))
	r.Method(http.MethodGet, "/settings", h(s.handleGetSettings))
	r.Method(http.MethodPatch, "/settings", h(s.handlePatchSettings))

	r.Method(http.MethodGet, "/accounts", h(s.handleListAccounts))
	r.Method(http.MethodPost, "/accounts", h(s.handleCreateAccount))
	r.Method(http.MethodGet, "/accounts/{id}", h(s.handleGetAccount))
	r.Method(http.MethodPatch, "/accounts/{id}", h(s.handleUpdateAccount))
	r.Method(http.MethodPost, "/accounts/{id}/balance", h(s.handleSetBalance))
	r.Method(http.MethodGet, "/net-worth", h(s.handleNetWorth))

	r.Method(http.MethodGet, "/categories", h(s.handleListCategories))
	r.Method(http.MethodGet, "/categories/top", h(s.handleTopCategories))
	r.Method(http.MethodPost, "/categories", h(s.handleCreateCategory))
	r.Method(http.MethodPatch, "/categories/{id}", h(s.handleUpdateCategory))
	r.Method(http.MethodDelete, "/categories/{id}", h(s.handleDeleteCategory))

	r.Method(http.MethodGet, "/transactions", h(s.handleListTransactions))
	r.Method(http.MethodPost, "/transactions", s.idempotent(s.handleCreateTransaction))
	r.Method(http.MethodGet, "/transactions/{id}", h(s.handleGetTransaction))
	r.Method(http.MethodPatch, "/transactions/{id}", h(s.handleUpdateTransaction))
	r.Method(http.MethodDelete, "/transactions/{id}", h(s.handleDeleteTransaction))
	r.Method(http.MethodPost, "/transfers", s.idempotent(s.handleCreateTransfer))
	r.Method(http.MethodGet, "/saved-filters", h(s.handleListSavedFilters))
	r.Method(http.MethodPost, "/saved-filters", h(s.handleCreateSavedFilter))
	r.Method(http.MethodPatch, "/saved-filters/{id}", h(s.handleUpdateSavedFilter))
	r.Method(http.MethodDelete, "/saved-filters/{id}", h(s.handleDeleteSavedFilter))

	r.Method(http.MethodGet, "/budget", h(s.handleBudget))
	r.Method(http.MethodPatch, "/periods/{id}", h(s.handlePatchPeriod))
	r.Method(http.MethodPut, "/periods/{id}/settled-lines/{lineID}", h(s.handleSettleLine))
	r.Method(http.MethodDelete, "/periods/{id}/settled-lines/{lineID}", h(s.handleSettleLine))
	r.Method(http.MethodGet, "/budget-plans", h(s.handleListPlans))
	r.Method(http.MethodPost, "/budget-plans", h(s.handleCreatePlan))
	r.Method(http.MethodPatch, "/budget-plans/{id}", h(s.handleUpdatePlan))
	r.Method(http.MethodPost, "/budget-plans/{id}/lines", h(s.handleCreateLine))
	r.Method(http.MethodPatch, "/budget-lines/{id}", h(s.handleUpdateLine))
	r.Method(http.MethodDelete, "/budget-lines/{id}", h(s.handleDeleteLine))

	r.Method(http.MethodGet, "/bills", h(s.handleBills))
	r.Method(http.MethodPost, "/bills", h(s.handleCreateBill))
	r.Method(http.MethodPatch, "/bills/{id}", h(s.handleUpdateBill))
	r.Method(http.MethodPost, "/bills/{id}/pay", h(s.handlePayBill))
	r.Method(http.MethodPost, "/bills/{id}/skip", h(s.handleSkipBill))
	r.Method(http.MethodDelete, "/bills/{id}/payments/{due}", h(s.handleUndoPayment))
	r.Method(http.MethodPost, "/installments", h(s.handleCreateInstallment))
	r.Method(http.MethodGet, "/calendar-feed", h(s.handleGetFeed))
	r.Method(http.MethodPost, "/calendar-feed", h(s.handleCreateFeed))
	r.Method(http.MethodDelete, "/calendar-feed", h(s.handleDeleteFeed))
	r.Method(http.MethodGet, "/export/backup.zip", h(s.handleBackup))
	r.Method(http.MethodGet, "/export/transactions.csv", h(s.handleTransactionsCSV))
	r.Method(http.MethodGet, "/reports", h(s.handleReports))
	r.Method(http.MethodGet, "/fire", h(s.handleFire))
	r.Method(http.MethodPut, "/fire", h(s.handleSaveFire))

	r.Method(http.MethodGet, "/templates", h(s.handleListTemplates))
	r.Method(http.MethodPost, "/templates", h(s.handleCreateTemplate))
	r.Method(http.MethodPatch, "/templates/{id}", h(s.handleUpdateTemplate))
	r.Method(http.MethodDelete, "/templates/{id}", h(s.handleDeleteTemplate))
	r.Method(http.MethodGet, "/rules", h(s.handleListRules))
	r.Method(http.MethodPost, "/rules", h(s.handleCreateRule))
	r.Method(http.MethodPatch, "/rules/{id}", h(s.handleUpdateRule))
	r.Method(http.MethodDelete, "/rules/{id}", h(s.handleDeleteRule))
	r.Method(http.MethodPost, "/transactions/prefill", h(s.handlePrefill))

	r.Method(http.MethodGet, "/goals", h(s.handleGoals))
	r.Method(http.MethodPost, "/goals", h(s.handleCreateGoal))
	r.Method(http.MethodPatch, "/goals/{id}", h(s.handleUpdateGoal))
	r.Method(http.MethodGet, "/goals/{id}/allocations", h(s.handleAllocations))
	r.Method(http.MethodPost, "/goals/{id}/allocations", h(s.handleAllocate))
	r.Method(http.MethodDelete, "/goals/{id}/allocations/{aid}", h(s.handleUndoAllocation))
	r.Method(http.MethodGet, "/events", h(s.handleEvents))
	r.Method(http.MethodPost, "/events", h(s.handleCreateEvent))
	r.Method(http.MethodPatch, "/events/{id}", h(s.handleUpdateEvent))
	r.Method(http.MethodDelete, "/events/{id}", h(s.handleDeleteEvent))
}

func idParam(r *http.Request) (uuid.UUID, error) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		return uuid.Nil, httpx.NotFound("Data")
	}
	return id, nil
}

func boolQuery(r *http.Request, key string) bool {
	b, _ := strconv.ParseBool(r.URL.Query().Get(key))
	return b
}

// recorder captures a response so it can be saved and replayed for a repeated Idempotency-Key.
type recorder struct {
	http.ResponseWriter
	status int
	body   bytes.Buffer
}

func (rec *recorder) WriteHeader(code int) { rec.status = code; rec.ResponseWriter.WriteHeader(code) }
func (rec *recorder) Write(b []byte) (int, error) {
	rec.body.Write(b)
	return rec.ResponseWriter.Write(b)
}

// idempotent replays the first successful response for the same Idempotency-Key, so a phone
// that retries on a flaky connection does not record the same lunch twice.
func (s *Service) idempotent(fn httpx.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
		if key == "" {
			httpx.Handler(fn).ServeHTTP(w, r)
			return
		}
		if len(key) > 100 {
			httpx.WriteError(w, r, httpx.BadRequest("Idempotency-Key terlalu panjang"))
			return
		}
		p := platform.MustPrincipal(r.Context())
		prev, err := s.idem.GetIdempotencyKey(r.Context(), coredb.GetIdempotencyKeyParams{UserID: p.UserID, Key: key})
		if err == nil {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Idempotent-Replayed", "true")
			w.WriteHeader(int(prev.StatusCode))
			_, _ = w.Write(prev.Response)
			return
		}
		if !dbx.IsNotFound(err) {
			httpx.WriteError(w, r, err)
			return
		}
		rec := &recorder{ResponseWriter: w, status: http.StatusOK}
		httpx.Handler(fn).ServeHTTP(rec, r)
		if rec.status < 300 && json.Valid(rec.body.Bytes()) {
			_ = s.idem.SaveIdempotencyKey(r.Context(), coredb.SaveIdempotencyKeyParams{
				UserID: p.UserID, Key: key, StatusCode: int32(rec.status), Response: bytes.TrimSpace(rec.body.Bytes()),
			})
		}
	})
}

func (s *Service) handleHome(w http.ResponseWriter, r *http.Request) error {
	home, err := s.Home(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, home)
	return nil
}

func (s *Service) handleSafeToSpend(w http.ResponseWriter, r *http.Request) error {
	v, err := s.SafeToSpend(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func aroundParam(r *http.Request) (*httpx.Date, error) {
	v := r.URL.Query().Get("around")
	if v == "" {
		return nil, nil
	}
	d, ok := httpx.ParseDate(v)
	if !ok {
		return nil, httpx.BadRequest("around harus berformat YYYY-MM-DD")
	}
	hd := httpx.NewDate(d)
	return &hd, nil
}

func (s *Service) handlePeriods(w http.ResponseWriter, r *http.Request) error {
	around, err := aroundParam(r)
	if err != nil {
		return err
	}
	v, err := s.PeriodAt(r.Context(), platform.MustPrincipal(r.Context()), around)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func (s *Service) handleListAccounts(w http.ResponseWriter, r *http.Request) error {
	accs, nw, err := s.ListAccounts(r.Context(), platform.MustPrincipal(r.Context()), boolQuery(r, "include_archived"))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"accounts": accs, "totals": nw})
	return nil
}

func (s *Service) handleNetWorth(w http.ResponseWriter, r *http.Request) error {
	_, nw, err := s.ListAccounts(r.Context(), platform.MustPrincipal(r.Context()), false)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, nw)
	return nil
}

func (s *Service) handleCreateAccount(w http.ResponseWriter, r *http.Request) error {
	var in CreateAccountInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	acc, err := s.CreateAccount(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, acc)
	return nil
}

func (s *Service) handleGetAccount(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	acc, err := s.GetAccount(r.Context(), platform.MustPrincipal(r.Context()), id)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, acc)
	return nil
}

func (s *Service) handleUpdateAccount(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in UpdateAccountInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	acc, err := s.UpdateAccount(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, acc)
	return nil
}

func (s *Service) handleSetBalance(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in struct {
		Balance *int64      `json:"balance"`
		TxnDate *httpx.Date `json:"txn_date"`
		Note    *string     `json:"note"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	if in.Balance == nil {
		return httpx.Validation(map[string]string{"balance": "wajib diisi"})
	}
	acc, err := s.SetBalance(r.Context(), platform.MustPrincipal(r.Context()), id, *in.Balance, in.TxnDate, cleanNote(in.Note))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, acc)
	return nil
}

func (s *Service) handleListCategories(w http.ResponseWriter, r *http.Request) error {
	cats, err := s.ListCategories(r.Context(), platform.MustPrincipal(r.Context()), boolQuery(r, "include_archived"))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"categories": cats})
	return nil
}

func (s *Service) handleTopCategories(w http.ResponseWriter, r *http.Request) error {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 10 {
		limit = 3
	}
	cats, err := s.TopCategories(r.Context(), platform.MustPrincipal(r.Context()), int32(limit))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"categories": cats})
	return nil
}

func (s *Service) handleCreateCategory(w http.ResponseWriter, r *http.Request) error {
	var in CreateCategoryInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	c, err := s.CreateCategory(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, c)
	return nil
}

func (s *Service) handleDeleteCategory(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	archived, err := s.DeleteCategory(r.Context(), platform.MustPrincipal(r.Context()), id)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"archived": archived})
	return nil
}

func (s *Service) handleUpdateCategory(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in UpdateCategoryInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	c, err := s.UpdateCategory(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, c)
	return nil
}

func (s *Service) handleListTransactions(w http.ResponseWriter, r *http.Request) error {
	q := r.URL.Query()
	f := TxnFilter{Cursor: q.Get("cursor")}
	if v := q.Get("limit"); v != "" {
		n, _ := strconv.Atoi(v)
		f.Limit = int32(n)
	}
	for key, dst := range map[string]**uuid.UUID{"event": &f.EventID, "account": &f.AccountID, "category": &f.CategoryID} {
		if v := q.Get(key); v != "" {
			id, err := uuid.Parse(v)
			if err != nil {
				return httpx.BadRequest(key + " harus UUID")
			}
			*dst = &id
		}
	}
	p := platform.MustPrincipal(r.Context())
	if v := q.Get("period"); v != "" {
		d, ok := httpx.ParseDate(v)
		if !ok {
			return httpx.BadRequest("period harus tanggal YYYY-MM-DD di dalam periodenya")
		}
		hd := httpx.NewDate(d)
		per, err := s.PeriodAt(r.Context(), p, &hd)
		if err != nil {
			return err
		}
		f.From, f.To = &per.Start.Time, &per.End.Time
	}
	for key, dst := range map[string]**time.Time{"from": &f.From, "to": &f.To} {
		if v := q.Get(key); v != "" {
			d, ok := httpx.ParseDate(v)
			if !ok {
				return httpx.BadRequest(key + " harus berformat YYYY-MM-DD")
			}
			*dst = &d
		}
	}
	if v := strings.TrimSpace(q.Get("q")); v != "" {
		v = trimTo(v, 60)
		f.Q = &v
	}
	if v := q.Get("kind"); v != "" {
		if !txnKinds[v] {
			return httpx.BadRequest("kind harus expense, income, atau transfer")
		}
		f.Kind = &v
	}
	for key, dst := range map[string]*[]uuid.UUID{"tags": &f.TagIDs, "exclude_tags": &f.ExcludeTag} {
		if v := q.Get(key); v != "" {
			ids, ok := parseIDList(v)
			if !ok {
				return httpx.BadRequest(key + " harus daftar UUID dipisah koma")
			}
			*dst = ids
		}
	}
	txns, next, err := s.ListTransactions(r.Context(), p, f)
	if err != nil {
		return err
	}
	var nextCursor *string
	if next != "" {
		nextCursor = &next
	}
	out := map[string]any{"transactions": txns, "next_cursor": nextCursor}
	// Totals only on the first page, and only when asked: the plain list does not need them.
	if f.Cursor == "" && boolQuery(r, "totals") {
		t, err := s.SumTransactions(r.Context(), p, f)
		if err != nil {
			return err
		}
		out["totals"] = t
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleListSavedFilters(w http.ResponseWriter, r *http.Request) error {
	v, err := s.ListSavedFilters(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"filters": v})
	return nil
}

func (s *Service) handleCreateSavedFilter(w http.ResponseWriter, r *http.Request) error {
	var in SavedFilterInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	v, err := s.CreateSavedFilter(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, v)
	return nil
}

func (s *Service) handleUpdateSavedFilter(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in SavedFilterInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	v, err := s.UpdateSavedFilter(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func (s *Service) handleDeleteSavedFilter(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteSavedFilter(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// txnResponse returns the saved row plus the fresh safe-to-spend, so the screen updates without a second request.
func (s *Service) txnResponse(w http.ResponseWriter, r *http.Request, status int, t Txn) error {
	safe, err := s.SafeToSpend(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, status, map[string]any{"transaction": t, "safe_to_spend": safe})
	return nil
}

func (s *Service) handleCreateTransaction(w http.ResponseWriter, r *http.Request) error {
	var in CreateTxnInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	t, err := s.CreateTransaction(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	return s.txnResponse(w, r, http.StatusCreated, t)
}

func (s *Service) handleCreateTransfer(w http.ResponseWriter, r *http.Request) error {
	var in TransferInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	t, err := s.CreateTransfer(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	return s.txnResponse(w, r, http.StatusCreated, t)
}

func (s *Service) handleGetTransaction(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	t, err := s.GetTransaction(r.Context(), platform.MustPrincipal(r.Context()), id)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, t)
	return nil
}

func (s *Service) handleUpdateTransaction(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in UpdateTxnInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	t, err := s.UpdateTransaction(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	return s.txnResponse(w, r, http.StatusOK, t)
}

func (s *Service) handleDeleteTransaction(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteTransaction(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

type settingsJSON struct {
	PaydayDay            int16  `json:"payday_day"`
	PaydayShift          string `json:"payday_shift"`
	HolidayCountry       string `json:"holiday_country"`
	CountCollectiveLeave bool   `json:"count_collective_leave"`
}

func (s *Service) handleGetSettings(w http.ResponseWriter, r *http.Request) error {
	st, err := s.q.GetSettings(r.Context(), platform.MustPrincipal(r.Context()).UserID)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, settingsJSON{st.PaydayDay, st.PaydayShift, st.HolidayCountry, st.CountCollectiveLeave})
	return nil
}

func (s *Service) handlePatchSettings(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		PaydayDay            *int16  `json:"payday_day"`
		PaydayShift          *string `json:"payday_shift"`
		CountCollectiveLeave *bool   `json:"count_collective_leave"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	f := httpx.Fields{}
	if !validDay(in.PaydayDay) {
		f.Add("payday_day", "harus 1-31")
	}
	if in.PaydayShift != nil && *in.PaydayShift != "next_workday" && *in.PaydayShift != "prev_workday" && *in.PaydayShift != "none" {
		f.Add("payday_shift", "harus next_workday, prev_workday, atau none")
	}
	if err := f.Err(); err != nil {
		return err
	}
	st, err := s.q.UpdateSettings(r.Context(), findb.UpdateSettingsParams{
		UserID: platform.MustPrincipal(r.Context()).UserID, PaydayDay: in.PaydayDay, PaydayShift: in.PaydayShift,
		CountCollectiveLeave: in.CountCollectiveLeave,
	})
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, settingsJSON{st.PaydayDay, st.PaydayShift, st.HolidayCountry, st.CountCollectiveLeave})
	return nil
}

func (s *Service) handleBudget(w http.ResponseWriter, r *http.Request) error {
	around, err := aroundParam(r)
	if err != nil {
		return err
	}
	v, err := s.Budget(r.Context(), platform.MustPrincipal(r.Context()), around)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func (s *Service) handlePatchPeriod(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in struct {
		PlanID uuid.UUID `json:"plan_id"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	if err := s.SetPeriodPlan(r.Context(), platform.MustPrincipal(r.Context()), id, in.PlanID); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleSettleLine(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	lineID, err := uuid.Parse(chi.URLParam(r, "lineID"))
	if err != nil {
		return httpx.NotFound("Baris anggaran")
	}
	if err := s.SetLineSettled(r.Context(), platform.MustPrincipal(r.Context()), id, lineID, r.Method == http.MethodPut); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleListPlans(w http.ResponseWriter, r *http.Request) error {
	plans, err := s.ListPlans(r.Context(), platform.MustPrincipal(r.Context()), boolQuery(r, "include_archived"))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"plans": plans})
	return nil
}

func (s *Service) handleCreatePlan(w http.ResponseWriter, r *http.Request) error {
	var in PlanInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	pl, err := s.CreatePlan(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, pl)
	return nil
}

func (s *Service) handleUpdatePlan(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in UpdatePlanInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	pl, err := s.UpdatePlan(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, pl)
	return nil
}

func (s *Service) handleCreateLine(w http.ResponseWriter, r *http.Request) error {
	planID, err := idParam(r)
	if err != nil {
		return err
	}
	var in LineInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	l, err := s.CreateLine(r.Context(), platform.MustPrincipal(r.Context()), planID, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, l)
	return nil
}

func (s *Service) handleUpdateLine(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in LineInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	l, err := s.UpdateLine(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, l)
	return nil
}

func (s *Service) handleDeleteLine(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteLine(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleBills(w http.ResponseWriter, r *http.Request) error {
	v, err := s.Bills(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}

func (s *Service) handleCreateBill(w http.ResponseWriter, r *http.Request) error {
	var in BillInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	b, err := s.CreateBill(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, b)
	return nil
}

func (s *Service) handleUpdateBill(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in UpdateBillInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	b, err := s.UpdateBill(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, b)
	return nil
}

func (s *Service) handlePayBill(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in PayInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	if err := s.PayBill(r.Context(), platform.MustPrincipal(r.Context()), id, in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleSkipBill(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in struct {
		DueDate httpx.Date `json:"due_date"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	if err := s.SkipBill(r.Context(), platform.MustPrincipal(r.Context()), id, in.DueDate.Time); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleUndoPayment(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	due, ok := httpx.ParseDate(chi.URLParam(r, "due"))
	if !ok {
		return httpx.Validation(map[string]string{"due": "format tanggal harus YYYY-MM-DD"})
	}
	if err := s.UndoPayment(r.Context(), platform.MustPrincipal(r.Context()), id, due); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleCreateInstallment(w http.ResponseWriter, r *http.Request) error {
	var in InstallmentInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	v, err := s.CreateInstallment(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, v)
	return nil
}

func (s *Service) handleReports(w http.ResponseWriter, r *http.Request) error {
	around, err := aroundParam(r)
	if err != nil {
		return err
	}
	var exclude []uuid.UUID
	if raw := r.URL.Query().Get("exclude_tags"); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			id, err := uuid.Parse(strings.TrimSpace(part))
			if err != nil {
				return httpx.Validation(map[string]string{"exclude_tags": "daftar id tag tidak valid"})
			}
			exclude = append(exclude, id)
		}
	}
	v, err := s.Reports(r.Context(), platform.MustPrincipal(r.Context()), around, exclude)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, v)
	return nil
}
