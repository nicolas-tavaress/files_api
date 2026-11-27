package httpapi

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSPA(t *testing.T) {
	dir := t.TempDir()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(os.WriteFile(filepath.Join(dir, "index.html"), []byte("<!doctype html><title>AulaHub</title>"), 0o644))
	must(os.MkdirAll(filepath.Join(dir, "assets"), 0o755))
	must(os.WriteFile(filepath.Join(dir, "assets", "app-123.js"), []byte("console.log(1)"), 0o644))
	h := spa(dir)

	casos := []struct {
		metodo, caminho string
		status          int
		contem, cache   string
	}{
		{"GET", "/", 200, "AulaHub", "no-cache"},
		{"GET", "/turmas/abc", 200, "AulaHub", "no-cache"},
		{"GET", "/sala/tok123", 200, "AulaHub", "no-cache"},
		{"GET", "/assets/app-123.js", 200, "console.log", "immutable"},
		{"GET", "/assets/nao-existe.js", 404, "", ""},
		{"GET", "/favicon.svg", 404, "", ""},
		{"GET", "/api/v1/nada", 404, "Rota não encontrada", ""},
		{"POST", "/turmas", 404, "", ""},
		{"GET", "/../../etc/passwd", 400, "", ""},
	}
	for _, c := range casos {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(c.metodo, c.caminho, nil))
		if rec.Code != c.status {
			t.Errorf("%s %s: status %d, quer %d", c.metodo, c.caminho, rec.Code, c.status)
		}
		if c.contem != "" && !strings.Contains(rec.Body.String(), c.contem) {
			t.Errorf("%s %s: corpo sem %q", c.metodo, c.caminho, c.contem)
		}
		if c.cache != "" && !strings.Contains(rec.Header().Get("Cache-Control"), c.cache) {
			t.Errorf("%s %s: Cache-Control %q", c.metodo, c.caminho, rec.Header().Get("Cache-Control"))
		}
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/turmas", nil))
	if !strings.Contains(rec.Header().Get("Content-Security-Policy"), "default-src 'self'") {
		t.Error("index.html sem CSP")
	}
}

func TestSPASemFront(t *testing.T) {
	for _, dir := range []string{"", t.TempDir()} {
		rec := httptest.NewRecorder()
		spa(dir).ServeHTTP(rec, httptest.NewRequest("GET", "/turmas", nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("dir %q: status %d, quer 404", dir, rec.Code)
		}
	}
}

func TestIPDe(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "172.18.0.3:5555"
	r.Header.Set("X-Forwarded-For", "6.6.6.6, 200.1.2.3")
	if got := ipDe(r, false); got != "172.18.0.3" {
		t.Errorf("sem proxy: %s", got)
	}
	if got := ipDe(r, true); got != "200.1.2.3" {
		t.Errorf("XFF: %s", got)
	}
	r.Header.Set("CF-Connecting-IP", "189.10.20.30")
	if got := ipDe(r, true); got != "189.10.20.30" {
		t.Errorf("CF: %s", got)
	}
	r.Header.Set("CF-Connecting-IP", "lixo")
	r.Header.Set("X-Forwarded-For", "lixo")
	if got := ipDe(r, true); got != "172.18.0.3" {
		t.Errorf("cabeçalhos inválidos: %s", got)
	}
}
