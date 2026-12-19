package core

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

type userJSON struct {
	ID          uuid.UUID       `json:"id"`
	Email       string          `json:"email"`
	DisplayName string          `json:"display_name"`
	Timezone    string          `json:"timezone"`
	Prefs       json.RawMessage `json:"prefs"`
}

func toUserJSON(u coredb.CoreUser) userJSON {
	prefs := json.RawMessage(u.Prefs)
	if len(prefs) == 0 {
		prefs = json.RawMessage("{}")
	}
	return userJSON{ID: u.ID, Email: u.Email, DisplayName: u.DisplayName, Timezone: u.Timezone, Prefs: prefs}
}

// PublicRoutes need no session.
func (s *Service) PublicRoutes(r chi.Router) {
	r.Method(http.MethodPost, "/auth/register", httpx.Handler(s.handleRegister))
	r.Method(http.MethodPost, "/auth/login", httpx.Handler(s.handleLogin))
	r.Method(http.MethodPost, "/auth/logout", httpx.Handler(s.handleLogout))
}

// Routes are mounted behind RequireAuth.
func (s *Service) Routes(r chi.Router) {
	r.Method(http.MethodGet, "/me", httpx.Handler(s.handleGetMe))
	r.Method(http.MethodPatch, "/me", httpx.Handler(s.handlePatchMe))
	r.Method(http.MethodGet, "/tags", httpx.Handler(s.handleListTags))
	r.Method(http.MethodPost, "/tags", httpx.Handler(s.handleCreateTag))
}

func (s *Service) handleRegister(w http.ResponseWriter, r *http.Request) error {
	var in RegisterInput
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	password := in.Password
	u, err := s.Register(r.Context(), in)
	if err != nil {
		return err
	}
	_, token, err := s.Login(r.Context(), u.Email, password, r.UserAgent())
	if err != nil {
		return err
	}
	s.setCookie(w, token, sessionTTL)
	httpx.JSON(w, http.StatusCreated, toUserJSON(u))
	return nil
}

func (s *Service) handleLogin(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	u, token, err := s.Login(r.Context(), in.Email, in.Password, r.UserAgent())
	if err != nil {
		return err
	}
	s.setCookie(w, token, sessionTTL)
	httpx.JSON(w, http.StatusOK, toUserJSON(u))
	return nil
}

func (s *Service) handleLogout(w http.ResponseWriter, r *http.Request) error {
	if c, err := r.Cookie(sessionCookie); err == nil && c.Value != "" {
		if err := s.Logout(r.Context(), c.Value); err != nil {
			return err
		}
	}
	s.setCookie(w, "", -1)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Service) handleGetMe(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	u, err := s.q.GetUserByID(r.Context(), p.UserID)
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusOK, toUserJSON(u))
	return nil
}

func (s *Service) handlePatchMe(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	var in struct {
		DisplayName *string          `json:"display_name"`
		Timezone    *string          `json:"timezone"`
		Prefs       *json.RawMessage `json:"prefs"`
		Language    *string          `json:"language"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	f := httpx.Fields{}
	if in.DisplayName != nil && strings.TrimSpace(*in.DisplayName) == "" {
		f.Add("display_name", "tidak boleh kosong")
	}
	if in.Timezone != nil {
		if _, err := time.LoadLocation(*in.Timezone); err != nil {
			f.Add("timezone", "zona waktu tidak dikenal")
		}
	}
	if in.Language != nil && *in.Language != httpx.LangEN && *in.Language != httpx.LangID {
		f.Add("language", "bahasa harus en atau id")
	}
	var prefs []byte
	if in.Prefs != nil {
		var obj map[string]any
		if json.Unmarshal(*in.Prefs, &obj) != nil {
			f.Add("prefs", "harus object JSON")
		}
		prefs = *in.Prefs
	}
	if err := f.Err(); err != nil {
		return err
	}
	u, err := s.q.UpdateUserProfile(r.Context(), coredb.UpdateUserProfileParams{
		ID: p.UserID, DisplayName: in.DisplayName, Timezone: in.Timezone, Prefs: prefs,
	})
	if err != nil {
		return err
	}
	if in.Language != nil {
		if u, err = s.q.SetUserLanguage(r.Context(), coredb.SetUserLanguageParams{ID: p.UserID, Language: *in.Language}); err != nil {
			return err
		}
	}
	httpx.JSON(w, http.StatusOK, toUserJSON(u))
	return nil
}

type tagJSON struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Color *string   `json:"color"`
}

func (s *Service) handleListTags(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	tags, err := s.q.ListTags(r.Context(), p.UserID)
	if err != nil {
		return err
	}
	out := make([]tagJSON, 0, len(tags))
	for _, t := range tags {
		out = append(out, tagJSON{ID: t.ID, Name: t.Name, Color: t.Color})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"tags": out})
	return nil
}

func (s *Service) handleCreateTag(w http.ResponseWriter, r *http.Request) error {
	p := platform.MustPrincipal(r.Context())
	var in struct {
		Name  string  `json:"name"`
		Color *string `json:"color"`
	}
	if err := httpx.Decode(r, &in); err != nil {
		return err
	}
	in.Name = strings.TrimSpace(strings.TrimPrefix(in.Name, "#"))
	if in.Name == "" {
		return httpx.Validation(map[string]string{"name": "wajib diisi"})
	}
	id, _ := uuid.NewV7()
	t, err := s.q.CreateTag(r.Context(), coredb.CreateTagParams{ID: id, UserID: p.UserID, Name: in.Name, Color: in.Color})
	if dbx.IsUniqueViolation(err) {
		return httpx.Validation(map[string]string{"name": "tag sudah ada"})
	}
	if err != nil {
		return err
	}
	httpx.JSON(w, http.StatusCreated, tagJSON{ID: t.ID, Name: t.Name, Color: t.Color})
	return nil
}
