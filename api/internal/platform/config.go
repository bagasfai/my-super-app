package platform

import (
	"os"
	"strconv"
)

type Config struct {
	Addr         string
	DatabaseURL  string
	CookieSecure bool
	AllowSignup  bool
}

func LoadConfig() Config {
	addr := env("ADDR", "")
	if addr == "" {
		addr = ":" + env("PORT", "8080")
	}
	return Config{
		Addr:         addr,
		DatabaseURL:  env("DATABASE_URL", "postgres://app:app@localhost:5434/superapp?sslmode=disable"),
		CookieSecure: envBool("COOKIE_SECURE", false),
		AllowSignup:  envBool("ALLOW_SIGNUP", true),
	}
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envBool(key string, def bool) bool {
	v, err := strconv.ParseBool(os.Getenv(key))
	if err != nil {
		return def
	}
	return v
}
