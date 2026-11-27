package servico

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"aulahub/api/internal/auth"
	"aulahub/api/internal/ids"
	"aulahub/api/internal/seed"
	"aulahub/api/internal/store"
)

var reEmail = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

// Cadastrar cria uma conta no espaço principal.
func (s *Servico) Cadastrar(ctx context.Context, in CadastroInput) (*Sessao, error) {
	nome := strings.TrimSpace(in.Nome)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	switch {
	case jsLen(nome) < 3:
		return nil, Invalido("Informe seu nome completo.", "nome")
	case !reEmail.MatchString(email):
		return nil, Invalido("Email inválido.", "email")
	case jsLen(in.Senha) < 6:
		return nil, Invalido("A senha precisa ter pelo menos 6 caracteres.", "senha")
	case len(in.Senha) > 72:
		return nil, Invalido("A senha pode ter até 72 bytes.", "senha")
	case in.Papel != Professor && in.Papel != Aluno:
		return nil, Invalido("Escolha um perfil.", "papel")
	}
	hash, err := auth.HashSenha(in.Senha)
	if err != nil {
		return nil, err
	}
	u := &store.Usuario{ID: ids.Novo(), Espaco: "", Nome: nome, Email: email, Papel: in.Papel, SenhaHash: hash, CriadoEm: s.agoraISO()}
	err = s.st.Tx(ctx, func(tx *store.Tx) error {
		if _, err := tx.UsuarioPorEmail("", email); err == nil {
			return conflito("Já existe uma conta com este email.")
		} else if !errors.Is(err, store.ErrNaoEncontrado) {
			return err
		}
		return tx.InserirUsuario(u)
	})
	if err != nil {
		return nil, err
	}
	return s.novaSessao(u, nil)
}

// Login autentica no espaço principal.
func (s *Servico) Login(ctx context.Context, email, senha string) (*Sessao, error) {
	var u *store.Usuario
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		var err error
		u, err = tx.UsuarioPorEmail("", strings.ToLower(strings.TrimSpace(email)))
		if errors.Is(err, store.ErrNaoEncontrado) {
			u = nil
			return nil
		}
		return err
	})
	if err != nil {
		return nil, err
	}
	hash := ""
	if u != nil {
		hash = u.SenhaHash
	}
	if !auth.ConferirSenha(hash, senha) || u == nil {
		return nil, &Erro{Status: http.StatusUnauthorized, Code: CodCredenciais, Msg: "Email ou senha incorretos."}
	}
	return s.novaSessao(u, nil)
}

// SessaoAtual devolve a sessão do ator com o mesmo token.
func (s *Servico) SessaoAtual(a *Ator) *Sessao {
	ses := &Sessao{Token: a.Token, Usuario: paraUsuario(a.Usuario)}
	if a.Sala != nil {
		ses.Demo = &SessaoDemo{SalaToken: a.Sala.Token, ExpiraEm: a.Sala.ExpiraEm}
	}
	return ses
}

func validarPapel(p string) error {
	if p != Professor && p != Aluno {
		return Invalido("Escolha um perfil.", "papel")
	}
	return nil
}

func (s *Servico) entrarComoVisitante(tx *store.Tx, token, papel string) (*store.Usuario, *store.Sala, error) {
	sala, err := s.salaAberta(tx, token)
	if err != nil {
		return nil, nil, err
	}
	if sala == nil {
		return nil, nil, errSala()
	}
	u, err := tx.UsuarioPorEmail(token, seed.EmailDemo(papel))
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, nil, NaoEncontrado("Visitante não encontrado.")
	}
	return u, sala, err
}

// TrocarPapel alterna, numa sessão demo, para o visitante do outro papel.
func (s *Servico) TrocarPapel(ctx context.Context, a *Ator, papel string) (*Sessao, error) {
	if a.Sala == nil {
		return nil, NaoAutenticado("Disponível apenas no modo apresentação.")
	}
	if err := validarPapel(papel); err != nil {
		return nil, err
	}
	var u *store.Usuario
	var sala *store.Sala
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		var err error
		u, sala, err = s.entrarComoVisitante(tx, a.Sala.Token, papel)
		return err
	})
	if err != nil {
		return nil, err
	}
	return s.novaSessao(u, sala)
}

// ---------- salas de apresentação ----------

func paraSala(sala *store.Sala, agora time.Time) SalaApresentacao {
	return SalaApresentacao{Token: sala.Token, CriadaEm: sala.CriadaEm, ExpiraEm: sala.ExpiraEm,
		Encerrada: sala.Encerrada || !agora.Before(parseISO(sala.ExpiraEm)), Entradas: sala.Entradas}
}

func hashChave(chave string) string {
	h := sha256.Sum256([]byte(chave))
	return hex.EncodeToString(h[:])
}

// CriarSala abre uma sala isolada com seu próprio seed.
func (s *Servico) CriarSala(ctx context.Context) (*SalaCriada, error) {
	if err := s.LimparSalasVencidas(ctx); err != nil {
		s.log.Warn("limpeza de salas falhou", "erro", err)
	}
	agora := s.Agora()
	chave := ids.Segredo(24)
	sala := &store.Sala{Token: ids.TokenSala(), CriadaEm: ids.ISO(agora), ExpiraEm: ids.ISO(agora.Add(DuracaoSala)), ChaveHash: hashChave(chave)}
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		if err := tx.InserirSala(sala); err != nil {
			return err
		}
		_, err := seed.Popular(tx, s.disco, sala.Token, true, agora, "")
		return err
	})
	if err != nil {
		_ = s.disco.RemoverEspaco(sala.Token)
		return nil, err
	}
	return &SalaCriada{SalaApresentacao: paraSala(sala, agora), ChaveApresentador: chave}, nil
}

// ObterSala é público: devolve a sala (encerrada=true se vencida).
func (s *Servico) ObterSala(ctx context.Context, token string) (*SalaApresentacao, error) {
	var out SalaApresentacao
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		sala, err := tx.SalaPorToken(token)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return errSala()
		}
		if err != nil {
			return err
		}
		out = paraSala(sala, s.Agora())
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// EntrarSala abre uma sessão de visitante e conta a entrada.
func (s *Servico) EntrarSala(ctx context.Context, token, papel string) (*Sessao, error) {
	if err := validarPapel(papel); err != nil {
		return nil, err
	}
	var u *store.Usuario
	var sala *store.Sala
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		var err error
		if u, sala, err = s.entrarComoVisitante(tx, token, papel); err != nil {
			return err
		}
		sala.Entradas++
		return tx.IncrementarEntradas(token)
	})
	if err != nil {
		return nil, err
	}
	return s.novaSessao(u, sala)
}

// EncerrarSala exige a chave do apresentador e apaga dados e arquivos do espaço.
func (s *Servico) EncerrarSala(ctx context.Context, token, chave string) error {
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		sala, err := tx.SalaPorToken(token)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return errSala()
		}
		if err != nil {
			return err
		}
		if chave == "" || subtle.ConstantTimeCompare([]byte(hashChave(chave)), []byte(sala.ChaveHash)) != 1 {
			return proibido("Chave do apresentador inválida.")
		}
		if err := tx.MarcarEncerrada(token); err != nil {
			return err
		}
		return tx.ApagarEspaco(token)
	})
	if err != nil {
		return err
	}
	return s.disco.RemoverEspaco(token)
}

// LimparSalasVencidas encerra salas vencidas (dados e arquivos) e esquece as
// que venceram há mais de 7 dias.
func (s *Servico) LimparSalasVencidas(ctx context.Context) error {
	agora := s.Agora()
	var tokens []string
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		var err error
		if tokens, err = tx.SalasVencidasAbertas(ids.ISO(agora)); err != nil {
			return err
		}
		for _, t := range tokens {
			if err := tx.MarcarEncerrada(t); err != nil {
				return err
			}
			if err := tx.ApagarEspaco(t); err != nil {
				return err
			}
		}
		return tx.PodarSalas(ids.ISO(agora.Add(-7 * 24 * time.Hour)))
	})
	if err != nil {
		return err
	}
	for _, t := range tokens {
		if err := s.disco.RemoverEspaco(t); err != nil {
			s.log.Warn("falha ao remover arquivos da sala", "erro", err)
		}
	}
	if len(tokens) > 0 {
		s.log.Info("salas vencidas encerradas", "quantidade", len(tokens))
	}
	return nil
}

// SemearPrincipal popula o espaço principal se ele não tiver usuários.
func (s *Servico) SemearPrincipal(ctx context.Context) (bool, error) {
	hash, err := auth.HashSenha(seed.SenhaPadrao)
	if err != nil {
		return false, err
	}
	semeou := false
	var gravados []string
	err = s.st.Tx(ctx, func(tx *store.Tx) error {
		n, err := tx.ContarUsuarios("")
		if err != nil || n > 0 {
			return err
		}
		semeou = true
		gravados, err = seed.Popular(tx, s.disco, "", false, s.Agora(), hash)
		return err
	})
	if err != nil {
		for _, id := range gravados {
			s.disco.Remover("", id)
		}
		return false, err
	}
	return semeou, nil
}
