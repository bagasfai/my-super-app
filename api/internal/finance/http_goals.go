package finance

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func (s *Service) handleGoals(w http.ResponseWriter, r *http.Request) error {
	out, err := s.Goals(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleCreateGoal(w http.ResponseWriter, r *http.Request) error {
	var in GoalInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.CreateGoal(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out)
	return nil
}

func (s *Service) handleUpdateGoal(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in GoalInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.UpdateGoal(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleAllocations(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	out, err := s.Allocations(r.Context(), platform.MustPrincipal(r.Context()), id)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleAllocate(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in AllocationInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.Allocate(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out)
	return nil
}

func (s *Service) handleUndoAllocation(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	aid, err := uuid.Parse(chi.URLParam(r, "aid"))
	if err != nil {
		return httpx.NotFound("Alokasi")
	}
	if err := s.UndoAllocation(r.Context(), platform.MustPrincipal(r.Context()), id, aid); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleEvents(w http.ResponseWriter, r *http.Request) error {
	out, err := s.Events(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleCreateEvent(w http.ResponseWriter, r *http.Request) error {
	var in EventInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.CreateEvent(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out)
	return nil
}

func (s *Service) handleUpdateEvent(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in EventInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.UpdateEvent(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleDeleteEvent(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteEvent(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
