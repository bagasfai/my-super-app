package finance

import (
	"net/http"

	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func (s *Service) handleListTemplates(w http.ResponseWriter, r *http.Request) error {
	out, err := s.ListTemplates(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleCreateTemplate(w http.ResponseWriter, r *http.Request) error {
	var in TemplateInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.CreateTemplate(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out)
	return nil
}

func (s *Service) handleUpdateTemplate(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in TemplateInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.UpdateTemplate(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleDeleteTemplate(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteTemplate(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleListRules(w http.ResponseWriter, r *http.Request) error {
	out, err := s.ListRules(r.Context(), platform.MustPrincipal(r.Context()))
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleCreateRule(w http.ResponseWriter, r *http.Request) error {
	var in RuleInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.CreateRule(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, out)
	return nil
}

func (s *Service) handleUpdateRule(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	var in RuleInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.UpdateRule(r.Context(), platform.MustPrincipal(r.Context()), id, in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}

func (s *Service) handleDeleteRule(w http.ResponseWriter, r *http.Request) error {
	id, err := idParam(r)
	if err != nil {
		return err
	}
	if err := s.DeleteRule(r.Context(), platform.MustPrincipal(r.Context()), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handlePrefill(w http.ResponseWriter, r *http.Request) error {
	var in PrefillInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	out, err := s.Prefill(r.Context(), platform.MustPrincipal(r.Context()), in)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, out)
	return nil
}
