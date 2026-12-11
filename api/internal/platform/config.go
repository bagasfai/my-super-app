package platform

import (
	"os"
	"strconv"
)

type Config struct {
	Addr         string
	DatabaseURL  string
	CookieSecure bool
}

func LoadConfig() Config {
	return Config{
		Addr:         env("ADDR", ":8080"),
		DatabaseURL:  env("DATABASE_URL", "postgres://app:app@localhost:5434/superapp?sslmode=disable"),
		CookieSecure: envBool("COOKIE_SECURE", false),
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
