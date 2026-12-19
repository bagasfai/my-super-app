package httpx

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestNormLang(t *testing.T) {
	for in, want := range map[string]string{"": LangEN, "en-US": LangEN, "id": LangID, "id-ID,id;q=0.9": LangID, "ID": LangID, "fr": LangEN, "idx": LangEN} {
		if got := NormLang(in); got != want {
			t.Errorf("NormLang(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestTranslate(t *testing.T) {
	cases := map[string]string{
		"wajib diisi":                        "required",
		"Akun tidak ditemukan":               "Account not found",
		"Baris anggaran tidak ditemukan":     "Budget line not found",
		"from harus berformat YYYY-MM-DD":    "from must be YYYY-MM-DD",
		"dana di tabungan ini cuma Rp50.000": "this goal only holds Rp50.000",
		"kategori ini bukan untuk pemasukan": "this category isn't for income",
		"minimal Rp100.000 (pokok per bulan) dan tidak lebih dari harga belanjanya": "at least Rp100.000 (principal per month) and no more than the purchase price",
		"Bayar Listrik":          "Pay Listrik",
		"Bayar dari BCA":         "Pay from BCA",
		"sesuatu yang belum ada": "sesuatu yang belum ada",
	}
	for in, want := range cases {
		if got := Translate(LangEN, in); got != want {
			t.Errorf("Translate(%q) = %q, want %q", in, got, want)
		}
	}
	if got := Translate(LangID, "wajib diisi"); got != "wajib diisi" {
		t.Errorf("Indonesian must pass through, got %q", got)
	}
}

func TestWriteErrorFollowsLanguage(t *testing.T) {
	for _, tc := range []struct{ header, cookie, msg, field string }{
		{"en-US", "", "Some fields need fixing", "required"},
		{"id-ID", "", "Ada isian yang belum benar", "wajib diisi"},
		{"id-ID", "en", "Some fields need fixing", "required"},
		{"", "", "Some fields need fixing", "required"},
	} {
		req := httptest.NewRequest(http.MethodPost, "/", nil)
		if tc.header != "" {
			req.Header.Set("Accept-Language", tc.header)
		}
		if tc.cookie != "" {
			req.AddCookie(&http.Cookie{Name: "lang", Value: tc.cookie})
		}
		rec := httptest.NewRecorder()
		Language(Handler(func(w http.ResponseWriter, r *http.Request) error {
			return Validation(Fields{"name": "wajib diisi"})
		})).ServeHTTP(rec, req)
		var body struct {
			Error struct {
				Message string            `json:"message"`
				Fields  map[string]string `json:"fields"`
			} `json:"error"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body.Error.Message != tc.msg || body.Error.Fields["name"] != tc.field {
			t.Errorf("header %q cookie %q: got %q / %q", tc.header, tc.cookie, body.Error.Message, body.Error.Fields["name"])
		}
	}
}

func TestLangFromDefaultsToEnglish(t *testing.T) {
	if LangFrom(context.Background()) != LangEN {
		t.Error("no language set must mean English")
	}
	if T(WithLang(context.Background(), "id"), "Tanpa kategori") != "Tanpa kategori" {
		t.Error("Indonesian context keeps the source text")
	}
	if T(WithLang(context.Background(), "en"), "Tanpa kategori") != "No category" {
		t.Error("English context translates")
	}
}
