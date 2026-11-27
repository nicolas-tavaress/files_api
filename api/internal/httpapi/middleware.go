package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"regexp"
	"runtime/debug"
	"slices"
	"time"

	"aulahub/api/internal/ids"
)

type chaveCtx int

const chaveCorrelation chaveCtx = iota

func correlationID(ctx context.Context) string {
	v, _ := ctx.Value(chaveCorrelation).(string)
	return v
}

var reCorrelation = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,128}$`)

type gravador struct {
	http.ResponseWriter
	status int
	bytes  int64
}

func (g *gravador) WriteHeader(s int) {
	if g.status == 0 {
		g.status = s
	}
	g.ResponseWriter.WriteHeader(s)
}

func (g *gravador) Write(b []byte) (int, error) {
	if g.status == 0 {
		g.status = http.StatusOK
	}
	n, err := g.ResponseWriter.Write(b)
	g.bytes += int64(n)
	return n, err
}

func (g *gravador) Unwrap() http.ResponseWriter { return g.ResponseWriter }

// base aplica correlation id, log, recuperação de pânico, CORS e cabeçalhos de segurança.
func (a *API) base(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		inicio := time.Now()
		cid := r.Header.Get("X-Correlation-Id")
		if !reCorrelation.MatchString(cid) {
			cid = ids.Novo()
		}
		w.Header().Set("X-Correlation-Id", cid)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		r = r.WithContext(context.WithValue(r.Context(), chaveCorrelation, cid))
		g := &gravador{ResponseWriter: w}

		defer func() {
			if p := recover(); p != nil {
				a.log.Error("pânico", "correlationId", cid, "erro", p, "stack", string(debug.Stack()))
				if g.status == 0 {
					escreverProblema(g, http.StatusInternalServerError, "ERRO_INTERNO", "Erro interno. Tente novamente.", "")
				}
			}
			rota := r.Pattern
			if rota == "" {
				rota = "(sem rota)"
			}
			a.log.Info("requisição",
				slog.String("metodo", r.Method),
				slog.String("rota", rota),
				slog.Int("status", g.status),
				slog.Int64("bytes", g.bytes),
				slog.Float64("duracaoMs", float64(time.Since(inicio).Microseconds())/1000),
				slog.String("correlationId", cid))
		}()

		if origem := r.Header.Get("Origin"); origem != "" && (slices.Contains(a.cfg.CORSOrigins, origem) || slices.Contains(a.cfg.CORSOrigins, "*")) {
			h := w.Header()
			h.Set("Access-Control-Allow-Origin", origem)
			h.Add("Vary", "Origin")
			h.Set("Access-Control-Expose-Headers", "X-Correlation-Id, Content-Disposition")
			if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
				h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
				h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Correlation-Id, X-Chave-Apresentador")
				h.Set("Access-Control-Max-Age", "600")
				g.WriteHeader(http.StatusNoContent)
				return
			}
		}
		next.ServeHTTP(g, r)
	})
}
