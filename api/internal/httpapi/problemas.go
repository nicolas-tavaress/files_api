package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"aulahub/api/internal/servico"
)

// CampoErro é um item de "errors" no Problem Details.
type CampoErro struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// Problema segue a RFC 9457 com as extensões code e errors.
type Problema struct {
	Type   string      `json:"type"`
	Title  string      `json:"title"`
	Status int         `json:"status"`
	Detail string      `json:"detail"`
	Code   string      `json:"code"`
	Errors []CampoErro `json:"errors,omitempty"`
}

func escreverJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func escreverProblema(w http.ResponseWriter, status int, code, detalhe, campo string) {
	p := Problema{Type: "about:blank", Title: http.StatusText(status), Status: status, Detail: detalhe, Code: code}
	if campo != "" {
		p.Errors = []CampoErro{{Field: campo, Message: detalhe}}
	}
	w.Header().Set("Content-Type", "application/problem+json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(p)
}

// erroDeCorpo indica corpo malformado ou grande demais.
type erroDeCorpo struct {
	status int
	msg    string
}

func (e *erroDeCorpo) Error() string { return e.msg }

func corpoGrande(limite int64) *erroDeCorpo {
	return &erroDeCorpo{status: http.StatusRequestEntityTooLarge, msg: fmt.Sprintf("O envio passa do limite de %s por requisição.", formatar(limite))}
}

func (a *API) responderErro(w http.ResponseWriter, r *http.Request, err error) {
	var e *servico.Erro
	var c *erroDeCorpo
	var mb *http.MaxBytesError
	switch {
	case errors.As(err, &e):
		escreverProblema(w, e.Status, e.Code, e.Msg, e.Field)
	case errors.As(err, &c):
		escreverProblema(w, c.status, servico.CodValidacao, c.msg, "")
	case errors.As(err, &mb):
		c := corpoGrande(mb.Limit)
		escreverProblema(w, c.status, servico.CodValidacao, c.msg, "")
	default:
		a.log.ErrorContext(r.Context(), "erro interno", slog.String("correlationId", correlationID(r.Context())), slog.Any("erro", err))
		escreverProblema(w, http.StatusInternalServerError, "ERRO_INTERNO", "Erro interno. Tente novamente.", "")
	}
}
