package httpx

import (
	"context"
	"net/http"
	"strings"
)

// Messages are written in Indonesian in the code; English readers get them through the en catalog.
const (
	LangEN = "en"
	LangID = "id"
)

type langKey struct{}

func WithLang(ctx context.Context, lang string) context.Context {
	return context.WithValue(ctx, langKey{}, NormLang(lang))
}

// LangFrom is the reader's language; English when nothing set it.
func LangFrom(ctx context.Context) string {
	if l, ok := ctx.Value(langKey{}).(string); ok {
		return l
	}
	return LangEN
}

// NormLang maps any tag to a language the app speaks: "id-ID" is Indonesian, everything else English.
func NormLang(tag string) string {
	tag = strings.ToLower(strings.TrimSpace(tag))
	if tag == "id" || strings.HasPrefix(tag, "id-") || strings.HasPrefix(tag, "id,") || strings.HasPrefix(tag, "id;") {
		return LangID
	}
	return LangEN
}

// Language reads the app's language choice: the lang cookie the web app sets, else Accept-Language.
func Language(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tag := r.Header.Get("Accept-Language")
		if c, err := r.Cookie("lang"); err == nil && c.Value != "" {
			tag = c.Value
		}
		next.ServeHTTP(w, r.WithContext(WithLang(r.Context(), tag)))
	})
}

// T returns s in the context's language. s is the Indonesian source text.
func T(ctx context.Context, s string) string { return Translate(LangFrom(ctx), s) }

// Translate turns an Indonesian message into lang, falling back to the source text when the catalog has no entry.
func Translate(lang, s string) string {
	if lang != LangEN || s == "" {
		return s
	}
	if v, ok := enCatalog[s]; ok {
		return v
	}
	for _, r := range enRules {
		if rest, ok := strings.CutPrefix(s, r.prefix); ok && r.prefix != "" {
			return r.fn(rest)
		}
		if rest, ok := strings.CutSuffix(s, r.suffix); ok && r.suffix != "" {
			return r.fn(rest)
		}
	}
	return s
}

func translateError(lang string, e *Error) *Error {
	if lang != LangEN {
		return e
	}
	out := *e
	out.Message = Translate(lang, e.Message)
	if len(e.Fields) > 0 {
		out.Fields = make(map[string]string, len(e.Fields))
		for k, v := range e.Fields {
			out.Fields[k] = Translate(lang, v)
		}
	}
	return &out
}
