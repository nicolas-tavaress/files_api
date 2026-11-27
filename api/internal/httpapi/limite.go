package httpapi

import (
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// limitador é uma janela deslizante em memória por chave (IP).
type limitador struct {
	mu      sync.Mutex
	max     int
	janela  time.Duration
	agora   func() time.Time
	eventos map[string][]time.Time
}

func novoLimitador(max int, janela time.Duration) *limitador {
	return &limitador{max: max, janela: janela, agora: time.Now, eventos: map[string][]time.Time{}}
}

// permitir registra um evento para a chave; se o limite estourou, devolve
// false e quanto falta para liberar.
func (l *limitador) permitir(chave string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	agora := l.agora()
	corte := agora.Add(-l.janela)
	// poda geral barata: chaves sem eventos recentes somem
	for k, v := range l.eventos {
		if len(v) == 0 || !v[len(v)-1].After(corte) {
			delete(l.eventos, k)
		}
	}
	lista := l.eventos[chave]
	i := 0
	for i < len(lista) && !lista[i].After(corte) {
		i++
	}
	lista = lista[i:]
	if len(lista) >= l.max {
		l.eventos[chave] = lista
		return false, lista[0].Add(l.janela).Sub(agora)
	}
	l.eventos[chave] = append(lista, agora)
	return true, 0
}

// ipDe devolve o IP do cliente. Com confiarProxy (atrás do túnel Cloudflare ou
// do Caddy), usa CF-Connecting-IP ou o último X-Forwarded-For — o que o proxy
// acrescentou —, já que o endereço da conexão é o do próprio proxy.
func ipDe(r *http.Request, confiarProxy bool) string {
	if confiarProxy {
		if ip := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); net.ParseIP(ip) != nil {
			return ip
		}
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			partes := strings.Split(xff, ",")
			if ip := strings.TrimSpace(partes[len(partes)-1]); net.ParseIP(ip) != nil {
				return ip
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// limitarSalas aplica o limite de criação de salas por IP (429 + Retry-After).
func (a *API) limitarSalas(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ok, espera := a.salas.permitir(ipDe(r, a.cfg.TrustProxy))
		if !ok {
			seg := int(espera.Seconds()) + 1
			w.Header().Set("Retry-After", strconv.Itoa(seg))
			escreverProblema(w, http.StatusTooManyRequests, "LIMITE",
				"Muitas salas criadas a partir deste endereço. Tente novamente mais tarde.", "")
			return
		}
		h(w, r)
	}
}
