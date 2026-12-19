package httpx

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
)

// Error is the one error shape every endpoint returns.
type Error struct {
	Status  int               `json:"-"`
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

func Validation(fields map[string]string) *Error {
	return &Error{Status: http.StatusUnprocessableEntity, Code: "validation", Message: "Ada isian yang belum benar", Fields: fields}
}

func BadRequest(msg string) *Error {
	return &Error{Status: http.StatusBadRequest, Code: "bad_request", Message: msg}
}

func NotFound(what string) *Error {
	return &Error{Status: http.StatusNotFound, Code: "not_found", Message: what + " tidak ditemukan"}
}

func Conflict(msg string) *Error {
	return &Error{Status: http.StatusConflict, Code: "conflict", Message: msg}
}

var Unauthorized = &Error{Status: http.StatusUnauthorized, Code: "unauthorized", Message: "Silakan login dulu"}

// Fields collects validation messages; Err returns nil when empty.
type Fields map[string]string

func (f Fields) Add(field, msg string) {
	if _, ok := f[field]; !ok {
		f[field] = msg
	}
}

func (f Fields) Err() error {
	if len(f) == 0 {
		return nil
	}
	return Validation(f)
}

func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if v != nil {
		_ = json.NewEncoder(w).Encode(v)
	}
}

func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	var e *Error
	lang := LangFrom(r.Context())
	if errors.As(err, &e) {
		JSON(w, e.Status, map[string]any{"error": translateError(lang, e)})
		return
	}
	slog.ErrorContext(r.Context(), "internal error", "method", r.Method, "path", r.URL.Path, "err", err)
	JSON(w, http.StatusInternalServerError, map[string]any{"error": translateError(lang, &Error{Code: "internal", Message: "Terjadi kesalahan di server"})})
}

// Handler lets handlers return an error instead of writing it themselves.
type Handler func(w http.ResponseWriter, r *http.Request) error

func (h Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		WriteError(w, r, err)
	}
}

func Decode(r *http.Request, dst any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var syn *json.SyntaxError
		var typ *json.UnmarshalTypeError
		switch {
		case errors.As(err, &typ):
			return Validation(map[string]string{typ.Field: "tipe datanya salah"})
		case errors.As(err, &syn):
			return BadRequest("JSON tidak valid")
		case errors.Is(err, errBadDate):
			return BadRequest(errBadDate.Error())
		case strings.HasPrefix(err.Error(), "json: unknown field"):
			return BadRequest(err.Error())
		default:
			return BadRequest("body tidak bisa dibaca")
		}
	}
	return nil
}

// Date is a calendar date that travels as "2026-12-28" in JSON.
type Date struct{ time.Time }

const DateLayout = "2006-01-02"

var errBadDate = errors.New("tanggal harus berformat YYYY-MM-DD")

func NewDate(t time.Time) Date { return Date{t} }

func (d Date) MarshalJSON() ([]byte, error) {
	if d.IsZero() {
		return []byte("null"), nil
	}
	return []byte(`"` + d.Format(DateLayout) + `"`), nil
}

func (d *Date) UnmarshalJSON(b []byte) error {
	s := strings.Trim(string(b), `"`)
	if s == "null" || s == "" {
		return nil
	}
	t, err := time.Parse(DateLayout, s)
	if err != nil {
		return errBadDate
	}
	d.Time = t
	return nil
}

func ParseDate(s string) (time.Time, bool) {
	t, err := time.Parse(DateLayout, s)
	return t, err == nil
}
