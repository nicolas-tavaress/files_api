package httpapi

import (
	"io/fs"
	"net/http"
	"os"
	"path"
	"strings"

	"aulahub/api/internal/servico"
)

// cspFront libera o necessário para o front: fontes do Google, blob: para
// pré-visualizar PDF/imagem dos anexos e o VLibras (script, fontes, iframe do
// avatar e APIs de tradução). Manter igual a deploy/nginx/comum.conf.
const cspFront = "" +
	"default-src 'self'; " +
	"script-src 'self' https://vlibras.gov.br https://cdn.jsdelivr.net; " +
	"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; " +
	"font-src 'self' https://fonts.gstatic.com https://vlibras.gov.br https://cdn.jsdelivr.net; " +
	"img-src 'self' data: blob: https://vlibras.gov.br https://cdn.jsdelivr.net; " +
	"frame-src 'self' blob: https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net; " +
	"connect-src 'self' https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net; " +
	"object-src 'none'; " +
	"base-uri 'self'; " +
	"form-action 'self'; " +
	"frame-ancestors 'none'"

// spa serve o front compilado (web/dist) com fallback para index.html, de modo
// que rotas do React Router (/turmas/..., /sala/...) funcionem ao recarregar.
// Sem diretório configurado (ou sem index.html), toda rota fora da API é 404.
func spa(dir string) http.Handler {
	semFront := func(w http.ResponseWriter, _ *http.Request) {
		escreverProblema(w, http.StatusNotFound, servico.CodNaoEncontrado, "Rota não encontrada.", "")
	}
	if dir == "" {
		return http.HandlerFunc(semFront)
	}
	raiz := os.DirFS(dir)
	if _, err := fs.Stat(raiz, "index.html"); err != nil {
		return http.HandlerFunc(semFront)
	}
	arquivos := http.FileServerFS(raiz)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
			semFront(w, r)
			return
		}
		h := w.Header()
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

		nome := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if nome != "" && nome != "index.html" && fs.ValidPath(nome) {
			if info, err := fs.Stat(raiz, nome); err == nil && !info.IsDir() {
				if strings.HasPrefix(nome, "assets/") {
					// Arquivos do Vite têm hash no nome: podem ficar em cache para sempre.
					h.Set("Cache-Control", "public, max-age=31536000, immutable")
				} else {
					h.Set("Cache-Control", "public, max-age=3600")
				}
				arquivos.ServeHTTP(w, r)
				return
			}
			if strings.HasPrefix(nome, "assets/") || path.Ext(nome) != "" {
				// Arquivo estático que não existe: 404 de verdade, não a SPA.
				http.NotFound(w, r)
				return
			}
		}
		h.Set("Cache-Control", "no-cache")
		h.Set("Content-Security-Policy", cspFront)
		h.Set("X-Frame-Options", "DENY")
		http.ServeFileFS(w, r, raiz, "index.html")
	})
}
