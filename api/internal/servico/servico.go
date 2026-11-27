// Package servico concentra as regras de negócio do AulaHub (as mesmas do
// mock em web/src/api/mock/mockClient.ts). Os handlers HTTP só traduzem.
package servico

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf16"

	"golang.org/x/text/unicode/norm"

	"aulahub/api/internal/arquivos"
	"aulahub/api/internal/auth"
	"aulahub/api/internal/ids"
	"aulahub/api/internal/store"
)

// DuracaoSala é quanto tempo uma sala de apresentação fica aberta.
const DuracaoSala = 3 * time.Hour

// Erro é um erro de regra de negócio com status HTTP e código do contrato.
type Erro struct {
	Status int
	Code   string
	Msg    string
	Field  string
}

func (e *Erro) Error() string { return e.Msg }

// Códigos de erro (iguais aos do mock).
const (
	CodNaoEncontrado  = "NAO_ENCONTRADO"
	CodSemPermissao   = "SEM_PERMISSAO"
	CodConflito       = "CONFLITO"
	CodValidacao      = "VALIDACAO"
	CodNaoAutenticado = "NAO_AUTENTICADO"
	CodCredenciais    = "CREDENCIAIS_INVALIDAS"
)

// NaoEncontrado: "<o> não encontrado(a)." (genero 'a' para femininos).
func NaoEncontrado(msg string) *Erro {
	return &Erro{Status: http.StatusNotFound, Code: CodNaoEncontrado, Msg: msg}
}

func proibido(msg string) *Erro {
	return &Erro{Status: http.StatusForbidden, Code: CodSemPermissao, Msg: msg}
}

func conflito(msg string) *Erro {
	return &Erro{Status: http.StatusConflict, Code: CodConflito, Msg: msg}
}

// Invalido cria um erro 422 VALIDACAO, opcionalmente com campo.
func Invalido(msg, campo string) *Erro {
	return &Erro{Status: http.StatusUnprocessableEntity, Code: CodValidacao, Msg: msg, Field: campo}
}

// NaoAutenticado cria um erro 401.
func NaoAutenticado(msg string) *Erro {
	if msg == "" {
		msg = "Sua sessão expirou. Entre novamente."
	}
	return &Erro{Status: http.StatusUnauthorized, Code: CodNaoAutenticado, Msg: msg}
}

var (
	errTurma    = func() *Erro { return NaoEncontrado("Turma não encontrada.") }
	errMaterial = func() *Erro { return NaoEncontrado("Material não encontrado.") }
	errAula     = func() *Erro { return NaoEncontrado("Aula não encontrada.") }
	errMateria  = func() *Erro { return NaoEncontrado("Matéria não encontrada.") }
	errArquivo  = func() *Erro { return NaoEncontrado("Arquivo não encontrado.") }
	errSala     = func() *Erro { return NaoEncontrado("Sala de apresentação não encontrada.") }
)

// Servico expõe as operações da API.
type Servico struct {
	st      *store.Store
	disco   *arquivos.Disco
	emissor *auth.Emissor
	log     *slog.Logger
	// Agora é o relógio (substituível nos testes).
	Agora func() time.Time
	// LimiteBlob: anexos de até este tamanho ficam no banco (BLOB); maiores, no disco.
	LimiteBlob int64
}

// LimiteBlobPadrao é o tamanho máximo de um anexo guardado no banco.
const LimiteBlobPadrao = 10 << 20 // 10 MiB

// Novo cria o serviço.
func Novo(st *store.Store, disco *arquivos.Disco, emissor *auth.Emissor, log *slog.Logger) *Servico {
	if log == nil {
		log = slog.Default()
	}
	return &Servico{st: st, disco: disco, emissor: emissor, log: log, Agora: time.Now, LimiteBlob: LimiteBlobPadrao}
}

func (s *Servico) agoraISO() string { return ids.ISO(s.Agora()) }

// Ator é quem está fazendo a requisição (resolvido a partir do token).
type Ator struct {
	Usuario *store.Usuario
	Espaco  string
	Token   string
	Sala    *store.Sala
}

func (s *Servico) salaAberta(tx *store.Tx, token string) (*store.Sala, error) {
	sala, err := tx.SalaPorToken(token)
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if sala.Encerrada || !s.Agora().Before(parseISO(sala.ExpiraEm)) {
		return nil, nil
	}
	return sala, nil
}

func parseISO(v string) time.Time {
	t, _ := time.Parse(time.RFC3339Nano, v)
	return t
}

// Autenticar valida o token e carrega o usuário no espaço do token.
func (s *Servico) Autenticar(ctx context.Context, token string) (*Ator, error) {
	if token == "" {
		return nil, NaoAutenticado("Entre para continuar.")
	}
	c, err := s.emissor.Validar(token)
	if err != nil {
		return nil, NaoAutenticado("")
	}
	ator := &Ator{Espaco: c.Espaco, Token: token}
	err = s.st.Tx(ctx, func(tx *store.Tx) error {
		if c.Espaco != "" {
			sala, err := s.salaAberta(tx, c.Espaco)
			if err != nil {
				return err
			}
			if sala == nil {
				return NaoAutenticado("Esta sala de apresentação foi encerrada.")
			}
			ator.Sala = sala
		}
		u, err := tx.UsuarioPorID(c.Espaco, c.Subject)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return NaoAutenticado("")
		}
		ator.Usuario = u
		return err
	})
	if err != nil {
		return nil, err
	}
	return ator, nil
}

func (s *Servico) novaSessao(u *store.Usuario, sala *store.Sala) (*Sessao, error) {
	agora := s.Agora()
	expira := agora.Add(auth.Validade)
	espaco := ""
	var demo *SessaoDemo
	if sala != nil {
		espaco = sala.Token
		if fim := parseISO(sala.ExpiraEm); fim.Before(expira) {
			expira = fim
		}
		demo = &SessaoDemo{SalaToken: sala.Token, ExpiraEm: sala.ExpiraEm}
	}
	tok, err := s.emissor.Emitir(u.ID, espaco, agora, expira)
	if err != nil {
		return nil, err
	}
	return &Sessao{Token: tok, Usuario: paraUsuario(u), Demo: demo}, nil
}

func paraUsuario(u *store.Usuario) Usuario {
	return Usuario{ID: u.ID, Nome: u.Nome, Email: u.Email, Papel: u.Papel}
}

// ---------- utilitários de texto ----------

// jsLen conta como String.prototype.length (unidades UTF-16).
func jsLen(s string) int { return len(utf16.Encode([]rune(s))) }

// Normalizar remove acentos e caixa (NFD sem marcas combinantes, minúsculas).
func Normalizar(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		if r >= 0x0300 && r <= 0x036f {
			continue
		}
		b.WriteRune(r)
	}
	return strings.ToLower(b.String())
}

func contem(lista []string, v string) bool {
	for _, x := range lista {
		if x == v {
			return true
		}
	}
	return false
}
