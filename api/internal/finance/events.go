package finance

import (
	"context"
	"sort"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/bagasfai/my-super-app/api/internal/finance/findb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type EventLineView struct {
	ID         *uuid.UUID `json:"id"` // null for "Lainnya": spending that matched no line
	Name       string     `json:"name"`
	Amount     int64      `json:"amount"`
	CategoryID *uuid.UUID `json:"category_id"`
	Spent      int64      `json:"spent"`
}

type Event struct {
	ID        uuid.UUID       `json:"id"`
	Name      string          `json:"name"`
	StartDate httpx.Date      `json:"start_date"`
	EndDate   httpx.Date      `json:"end_date"`
	Days      int             `json:"days"`
	Status    string          `json:"status"` // upcoming, ongoing, done
	GoalID    *uuid.UUID      `json:"goal_id"`
	GoalName  *string         `json:"goal_name"`
	Notes     *string         `json:"notes"`
	Budget    int64           `json:"budget"`
	Spent     int64           `json:"spent"`
	Reserved  int64           `json:"reserved"` // what this event holds back from Aman dipakai now
	Lines     []EventLineView `json:"lines"`
}

type EventsView struct {
	Today        httpx.Date `json:"today"`
	EventReserve int64      `json:"event_reserve"`
	Events       []Event    `json:"events"`
}

// eventBook loads every event with its lines and spending. periodEnd decides which events count
// towards E: those not finished yet that start before the next payday.
func (s *Service) eventBook(ctx context.Context, q *findb.Queries, p platform.Principal, periodEnd time.Time) ([]Event, int64, error) {
	evs, err := q.ListEvents(ctx, p.UserID)
	if err != nil {
		return nil, 0, err
	}
	lines, err := q.EventLinesForUser(ctx, p.UserID)
	if err != nil {
		return nil, 0, err
	}
	spend, err := q.EventSpending(ctx, p.UserID)
	if err != nil {
		return nil, 0, err
	}
	goals, err := q.ListGoals(ctx, findb.ListGoalsParams{UserID: p.UserID, FromDate: periodEnd, ToDate: periodEnd})
	if err != nil {
		return nil, 0, err
	}
	goalName := map[uuid.UUID]string{}
	for _, g := range goals {
		goalName[g.ID] = g.Name
	}
	linesBy := map[uuid.UUID][]findb.FinanceEventLine{}
	for _, l := range lines {
		linesBy[l.EventID] = append(linesBy[l.EventID], l)
	}
	spendBy := map[uuid.UUID][]findb.EventSpendingRow{}
	for _, t := range spend {
		spendBy[t.EventID] = append(spendBy[t.EventID], t)
	}
	today := s.today(p)
	out := make([]Event, 0, len(evs))
	var reserve int64
	for _, e := range evs {
		ev := Event{
			ID: e.ID, Name: e.Name, StartDate: httpx.NewDate(e.StartDate), EndDate: httpx.NewDate(e.EndDate),
			Days: daysBetween(e.StartDate, e.EndDate) + 1, GoalID: e.GoalID, Notes: e.Notes, Lines: []EventLineView{},
		}
		switch {
		case today.Before(e.StartDate):
			ev.Status = "upcoming"
		case today.After(e.EndDate):
			ev.Status = "done"
		default:
			ev.Status = "ongoing"
		}
		if e.GoalID != nil {
			if n, ok := goalName[*e.GoalID]; ok {
				ev.GoalName = &n
			}
		}
		match := make([]EventLine, 0, len(linesBy[e.ID]))
		idx := map[uuid.UUID]int{}
		for _, l := range linesBy[e.ID] {
			id := l.ID
			idx[id] = len(ev.Lines)
			ev.Lines = append(ev.Lines, EventLineView{ID: &id, Name: l.Name, Amount: l.Amount, CategoryID: l.CategoryID})
			match = append(match, EventLine{ID: l.ID, CategoryID: l.CategoryID})
			ev.Budget += l.Amount
		}
		var other int64
		for _, t := range spendBy[e.ID] {
			amt := -t.Amount
			ev.Spent += amt
			if line := AssignEventLine(match, t.CategoryID, t.ParentCategoryID); line != nil {
				ev.Lines[idx[*line]].Spent += amt
			} else {
				other += amt
			}
		}
		if other != 0 {
			ev.Lines = append(ev.Lines, EventLineView{Name: "Lainnya", Spent: other})
		}
		if e.GoalID == nil && !today.After(e.EndDate) && !e.StartDate.After(periodEnd) {
			ev.Reserved = max(ev.Budget-ev.Spent, 0)
			reserve += ev.Reserved
		}
		out = append(out, ev)
	}
	rank := map[string]int{"ongoing": 0, "upcoming": 1, "done": 2}
	sort.SliceStable(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if rank[a.Status] != rank[b.Status] {
			return rank[a.Status] < rank[b.Status]
		}
		if a.Status == "done" {
			return a.EndDate.After(b.EndDate.Time)
		}
		return a.StartDate.Before(b.StartDate.Time)
	})
	return out, reserve, nil
}

// eventReserve is E in Aman dipakai.
func (s *Service) eventReserve(ctx context.Context, q *findb.Queries, p platform.Principal, periodEnd time.Time) (int64, error) {
	_, r, err := s.eventBook(ctx, q, p, periodEnd)
	return r, err
}

func (s *Service) Events(ctx context.Context, p platform.Principal) (EventsView, error) {
	per, err := s.PeriodAt(ctx, p, nil)
	if err != nil {
		return EventsView{}, err
	}
	evs, reserve, err := s.eventBook(ctx, s.q, p, per.End.Time)
	if err != nil {
		return EventsView{}, err
	}
	return EventsView{Today: httpx.NewDate(s.today(p)), EventReserve: reserve, Events: evs}, nil
}

type EventLineInput struct {
	Name       string     `json:"name"`
	Amount     int64      `json:"amount"`
	CategoryID *uuid.UUID `json:"category_id"`
}

type EventInput struct {
	Name      string           `json:"name"`
	StartDate httpx.Date       `json:"start_date"`
	EndDate   httpx.Date       `json:"end_date"`
	GoalID    *uuid.UUID       `json:"goal_id"`
	Notes     *string          `json:"notes"`
	Lines     []EventLineInput `json:"lines"`
}

func (s *Service) saveEvent(ctx context.Context, p platform.Principal, id *uuid.UUID, in EventInput) (uuid.UUID, error) {
	f := httpx.Fields{}
	name := cleanName(f, "name", in.Name)
	if in.StartDate.IsZero() {
		f.Add("start_date", "wajib diisi")
	}
	if in.EndDate.IsZero() {
		in.EndDate = in.StartDate
	}
	if !in.StartDate.IsZero() && in.EndDate.Before(in.StartDate.Time) {
		f.Add("end_date", "tidak boleh sebelum tanggal mulai")
	}
	if len(in.Lines) > 30 {
		f.Add("lines", "maksimal 30 baris")
	}
	var out uuid.UUID
	err := dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if in.GoalID != nil {
			if _, err := q.GetGoal(ctx, findb.GetGoalParams{ID: *in.GoalID, UserID: p.UserID}); dbx.IsNotFound(err) {
				f.Add("goal_id", "tabungan tidak ditemukan")
			} else if err != nil {
				return err
			}
		}
		for i, l := range in.Lines {
			key := "lines." + strconv.Itoa(i)
			if l.Amount < 0 {
				f.Add(key+".amount", "tidak boleh minus")
			}
			if trimmed := cleanName(httpx.Fields{}, "", l.Name); trimmed == "" {
				f.Add(key+".name", "wajib diisi")
			}
			if l.CategoryID != nil {
				cat, err := q.GetCategory(ctx, findb.GetCategoryParams{ID: *l.CategoryID, UserID: p.UserID})
				if dbx.IsNotFound(err) || (err == nil && cat.Kind != "expense") {
					f.Add(key+".category_id", "pilih kategori pengeluaran")
				} else if err != nil {
					return err
				}
			}
		}
		if err := f.Err(); err != nil {
			return err
		}
		if id == nil {
			nid, _ := uuid.NewV7()
			if _, err := q.CreateEvent(ctx, findb.CreateEventParams{
				ID: nid, UserID: p.UserID, Name: name, StartDate: in.StartDate.Time, EndDate: in.EndDate.Time, GoalID: in.GoalID, Notes: cleanNote(in.Notes),
			}); err != nil {
				return err
			}
			out = nid
		} else {
			if _, err := q.UpdateEvent(ctx, findb.UpdateEventParams{
				ID: *id, UserID: p.UserID, Name: name, StartDate: in.StartDate.Time, EndDate: in.EndDate.Time, GoalID: in.GoalID, Notes: cleanNote(in.Notes),
			}); dbx.IsNotFound(err) {
				return httpx.NotFound("Acara")
			} else if err != nil {
				return err
			}
			if err := q.ClearEventLines(ctx, *id); err != nil {
				return err
			}
			out = *id
		}
		for i, l := range in.Lines {
			lid, _ := uuid.NewV7()
			if err := q.CreateEventLine(ctx, findb.CreateEventLineParams{
				ID: lid, EventID: out, Name: cleanName(httpx.Fields{}, "", l.Name), Amount: l.Amount, CategoryID: l.CategoryID, SortOrder: int32(i),
			}); err != nil {
				return err
			}
		}
		return nil
	})
	return out, err
}

func (s *Service) eventByID(ctx context.Context, p platform.Principal, id uuid.UUID) (Event, error) {
	v, err := s.Events(ctx, p)
	if err != nil {
		return Event{}, err
	}
	for _, e := range v.Events {
		if e.ID == id {
			return e, nil
		}
	}
	return Event{}, httpx.NotFound("Acara")
}

func (s *Service) CreateEvent(ctx context.Context, p platform.Principal, in EventInput) (Event, error) {
	id, err := s.saveEvent(ctx, p, nil, in)
	if err != nil {
		return Event{}, err
	}
	return s.eventByID(ctx, p, id)
}

func (s *Service) UpdateEvent(ctx context.Context, p platform.Principal, id uuid.UUID, in EventInput) (Event, error) {
	if _, err := s.saveEvent(ctx, p, &id, in); err != nil {
		return Event{}, err
	}
	return s.eventByID(ctx, p, id)
}

// DeleteEvent removes the event; its expenses stay and go back to the normal budget.
func (s *Service) DeleteEvent(ctx context.Context, p platform.Principal, id uuid.UUID) error {
	if _, err := s.q.GetEvent(ctx, findb.GetEventParams{ID: id, UserID: p.UserID}); dbx.IsNotFound(err) {
		return httpx.NotFound("Acara")
	} else if err != nil {
		return err
	}
	return s.q.DeleteEvent(ctx, findb.DeleteEventParams{ID: id, UserID: p.UserID})
}

// syncEventAllocation keeps a goal-funded event in step with its goal: an expense paid from the
// goal's own account takes that money out of the goal. Called after every create or update.
func syncEventAllocation(ctx context.Context, q *findb.Queries, p platform.Principal, txnID uuid.UUID, eventID *uuid.UUID, accountID uuid.UUID, amount int64, date time.Time) error {
	if err := q.DeleteAllocationsForTxn(ctx, &txnID); err != nil {
		return err
	}
	if eventID == nil || amount >= 0 {
		return nil
	}
	ev, err := q.GetEvent(ctx, findb.GetEventParams{ID: *eventID, UserID: p.UserID})
	if err != nil || ev.GoalID == nil {
		return err
	}
	g, err := q.GetGoal(ctx, findb.GetGoalParams{ID: *ev.GoalID, UserID: p.UserID})
	if err != nil || g.AccountID != accountID {
		return err
	}
	id, _ := uuid.NewV7()
	_, err = q.CreateAllocation(ctx, findb.CreateAllocationParams{ID: id, UserID: p.UserID, GoalID: g.ID, AllocDate: date, Amount: amount, TransactionID: &txnID, Note: ptr(httpx.T(ctx, "Dipakai untuk "+ev.Name))})
	return err
}
