package core

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/bagasfai/my-super-app/api/internal/core/coredb"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

const (
	sessionCookie = "sid"
	sessionTTL    = 30 * 24 * time.Hour
	touchEvery    = time.Hour
)

// NewUserHook lets other modules set up their own data for a new user inside the
// same database transaction. core never imports finance; main wires finance in here.
type NewUserHook func(ctx context.Context, tx pgx.Tx, userID uuid.UUID) error

type Service struct {
	pool         *pgxpool.Pool
	q            *coredb.Queries
	clock        platform.Clock
	cookieSecure bool
	allowSignup  bool
	limiter      *loginLimiter
	newUserHooks []NewUserHook
}

type Options struct {
	CookieSecure bool
	// AllowSignup off in production once the owner's account exists.
	AllowSignup bool
}

func NewService(pool *pgxpool.Pool, clock platform.Clock, opts Options) *Service {
	return &Service{
		pool: pool, q: coredb.New(pool), clock: clock,
		cookieSecure: opts.CookieSecure, allowSignup: opts.AllowSignup,
		limiter: newLoginLimiter(10, 15*time.Minute),
	}
}

func (s *Service) OnNewUser(h NewUserHook) { s.newUserHooks = append(s.newUserHooks, h) }

// Queries exposes core reads (holidays, tags) to modules that depend on core.
func (s *Service) Queries() *coredb.Queries { return s.q }

type RegisterInput struct {
	Email       string `json:"email"`
	Password    string `json:"password"`
	DisplayName string `json:"display_name"`
	Timezone    string `json:"timezone"`
	Language    string `json:"language"`
}

func (in *RegisterInput) validate() error {
	f := httpx.Fields{}
	in.Email = strings.TrimSpace(strings.ToLower(in.Email))
	in.DisplayName = strings.TrimSpace(in.DisplayName)
	if _, err := mail.ParseAddress(in.Email); err != nil {
		f.Add("email", "email tidak valid")
	}
	if utf8.RuneCountInString(in.Password) < 8 {
		f.Add("password", "minimal 8 karakter")
	}
	if in.DisplayName == "" {
		f.Add("display_name", "wajib diisi")
	}
	switch in.Language {
	case "":
		in.Language = httpx.LangEN
	case httpx.LangEN, httpx.LangID:
	default:
		f.Add("language", "bahasa harus en atau id")
	}
	if in.Timezone == "" {
		in.Timezone = "Asia/Jakarta"
	} else if _, err := time.LoadLocation(in.Timezone); err != nil {
		f.Add("timezone", "zona waktu tidak dikenal")
	}
	return f.Err()
}

func (s *Service) Register(ctx context.Context, in RegisterInput) (coredb.CoreUser, error) {
	if !s.allowSignup {
		return coredb.CoreUser{}, errSignupClosed
	}
	if err := in.validate(); err != nil {
		return coredb.CoreUser{}, err
	}
	hash, err := HashPassword(in.Password)
	if err != nil {
		return coredb.CoreUser{}, err
	}
	id, err := uuid.NewV7()
	if err != nil {
		return coredb.CoreUser{}, err
	}
	var user coredb.CoreUser
	err = dbx.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		u, err := s.q.WithTx(tx).CreateUser(ctx, coredb.CreateUserParams{
			ID: id, Email: in.Email, PasswordHash: hash, DisplayName: in.DisplayName, Timezone: in.Timezone,
			Prefs: []byte(`{"language":"` + in.Language + `"}`),
		})
		if err != nil {
			if dbx.IsUniqueViolation(err) {
				return httpx.Validation(map[string]string{"email": "email sudah terdaftar"})
			}
			return err
		}
		hookCtx := httpx.WithLang(ctx, in.Language)
		for _, hook := range s.newUserHooks {
			if err := hook(hookCtx, tx, u.ID); err != nil {
				return err
			}
		}
		user = u
		return nil
	})
	return user, err
}

var (
	errBadLogin      = &httpx.Error{Status: http.StatusUnauthorized, Code: "invalid_credentials", Message: "Email atau password salah"}
	errTooManyLogins = &httpx.Error{Status: http.StatusTooManyRequests, Code: "too_many_attempts", Message: "Terlalu banyak percobaan. Coba lagi 15 menit lagi"}
	errSignupClosed  = &httpx.Error{Status: http.StatusForbidden, Code: "signup_closed", Message: "Pendaftaran akun baru ditutup"}
)

// Login returns the raw session token; only its SHA-256 is stored.
func (s *Service) Login(ctx context.Context, email, password, userAgent string) (coredb.CoreUser, string, error) {
	email = strings.TrimSpace(strings.ToLower(email))
	if s.limiter.Blocked(email, s.clock.Now()) {
		return coredb.CoreUser{}, "", errTooManyLogins
	}
	u, err := s.q.GetUserByEmail(ctx, email)
	if dbx.IsNotFound(err) {
		// Hash anyway so a missing email takes as long as a wrong password.
		_, _ = HashPassword(password)
		s.limiter.Fail(email, s.clock.Now())
		return coredb.CoreUser{}, "", errBadLogin
	}
	if err != nil {
		return coredb.CoreUser{}, "", err
	}
	ok, err := VerifyPassword(password, u.PasswordHash)
	if err != nil {
		return coredb.CoreUser{}, "", err
	}
	if !ok {
		s.limiter.Fail(email, s.clock.Now())
		return coredb.CoreUser{}, "", errBadLogin
	}
	s.limiter.Reset(email)
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return coredb.CoreUser{}, "", err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	id, _ := uuid.NewV7()
	ua := userAgent
	err = s.q.CreateSession(ctx, coredb.CreateSessionParams{
		ID: id, UserID: u.ID, TokenHash: hashToken(token), UserAgent: &ua,
		ExpiresAt: s.clock.Now().Add(sessionTTL),
	})
	return u, token, err
}

func (s *Service) Logout(ctx context.Context, token string) error {
	return s.q.DeleteSessionByTokenHash(ctx, hashToken(token))
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func (s *Service) setCookie(w http.ResponseWriter, token string, maxAge time.Duration) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		MaxAge:   int(maxAge.Seconds()),
		HttpOnly: true,
		Secure:   s.cookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

// RequireAuth resolves the session cookie into a Principal, sliding its expiry at most once an hour.
func (s *Service) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(sessionCookie)
		if err != nil || c.Value == "" {
			httpx.WriteError(w, r, httpx.Unauthorized)
			return
		}
		sess, err := s.q.GetSessionByTokenHash(r.Context(), hashToken(c.Value))
		if dbx.IsNotFound(err) {
			s.setCookie(w, "", -1)
			httpx.WriteError(w, r, httpx.Unauthorized)
			return
		}
		if err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		now := s.clock.Now()
		if now.Sub(sess.LastSeenAt) > touchEvery {
			if err := s.q.TouchSession(r.Context(), coredb.TouchSessionParams{ID: sess.ID, ExpiresAt: now.Add(sessionTTL)}); err == nil {
				s.setCookie(w, c.Value, sessionTTL)
			}
		}
		ctx := platform.WithPrincipal(r.Context(), platform.Principal{UserID: sess.UserID, Timezone: sess.Timezone})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
