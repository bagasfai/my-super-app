package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata" // users pick IANA zones; do not depend on the image having tzdata

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/bagasfai/my-super-app/api/db/migrations"
	"github.com/bagasfai/my-super-app/api/internal/core"
	"github.com/bagasfai/my-super-app/api/internal/finance"
	"github.com/bagasfai/my-super-app/api/internal/platform"
	"github.com/bagasfai/my-super-app/api/internal/platform/dbx"
	"github.com/bagasfai/my-super-app/api/internal/platform/httpx"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg := platform.LoadConfig()
	pool, err := dbx.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := dbx.Migrate(ctx, pool, migrations.FS); err != nil {
		return err
	}

	clock := platform.SystemClock{}
	coreSvc := core.NewService(pool, clock, core.Options{CookieSecure: cfg.CookieSecure, AllowSignup: cfg.AllowSignup})
	financeSvc := finance.NewService(pool, clock, coreSvc.Queries())
	coreSvc.OnNewUser(finance.SeedNewUser)

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           routes(coreSvc, financeSvc),
		ReadHeaderTimeout: 5 * time.Second,
	}
	errCh := make(chan error, 1)
	go func() {
		slog.Info("listening", "addr", cfg.Addr, "signup", cfg.AllowSignup, "secure_cookie", cfg.CookieSecure)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		slog.Info("shutting down")
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

func routes(coreSvc *core.Service, financeSvc *finance.Service) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, middleware.Logger, middleware.Recoverer, httpx.Language)

	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) })
	r.Route("/api/v1", func(r chi.Router) {
		// The web app pings this through its /api proxy to learn the server is reachable again.
		r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			w.Write([]byte("ok"))
		})
		coreSvc.PublicRoutes(r)
		financeSvc.PublicRoutes(r) // calendar feed: the token in the URL is the key
		r.Group(func(r chi.Router) {
			r.Use(coreSvc.RequireAuth)
			coreSvc.Routes(r)
			r.Route("/finance", financeSvc.Routes)
		})
	})
	r.NotFound(func(w http.ResponseWriter, r *http.Request) { httpx.WriteError(w, r, httpx.NotFound("Endpoint")) })
	return r
}
