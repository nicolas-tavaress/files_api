package servico

import (
	"context"
	"errors"
	"fmt"
	"math"
	"regexp"
	"sort"
	"strings"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"

	"aulahub/api/internal/ids"
	"aulahub/api/internal/store"
)

// ---------- vínculo ----------

func (s *Servico) papelNa(tx *store.Tx, a *Ator, turmaID string) (string, error) {
	return tx.PapelNaTurma(a.Espaco, turmaID, a.Usuario.ID)
}

// turmaVisivel: sem vínculo → 404.
func (s *Servico) turmaVisivel(tx *store.Tx, a *Ator, turmaID string) (*store.Turma, string, error) {
	t, err := tx.TurmaPorID(a.Espaco, turmaID)
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, "", errTurma()
	}
	if err != nil {
		return nil, "", err
	}
	papel, err := s.papelNa(tx, a, t.ID)
	if err != nil {
		return nil, "", err
	}
	if papel == "" {
		return nil, "", errTurma()
	}
	return t, papel, nil
}

func (s *Servico) turmaDoProfessor(tx *store.Tx, a *Ator, turmaID string) (*store.Turma, error) {
	t, papel, err := s.turmaVisivel(tx, a, turmaID)
	if err != nil {
		return nil, err
	}
	if papel != Professor {
		return nil, proibido("Somente professores da turma podem fazer isso.")
	}
	return t, nil
}

// ---------- mapeamentos ----------

func pessoas(tx *store.Tx, esp string, idsU []string) ([]PessoaResumo, error) {
	nomes, err := tx.NomesUsuarios(esp, idsU)
	if err != nil {
		return nil, err
	}
	out := make([]PessoaResumo, 0, len(idsU))
	for _, id := range idsU {
		nome, ok := nomes[id]
		if !ok {
			nome = "Usuário removido"
		}
		out = append(out, PessoaResumo{ID: id, Nome: nome})
	}
	return out, nil
}

func visivel(papel, status string) bool { return papel == Professor || status == Publicado }

func (s *Servico) paraTurma(tx *store.Tx, a *Ator, t *store.Turma, papel string, detalhe bool) (*Turma, error) {
	profIDs, err := tx.Membros(a.Espaco, t.ID, Professor)
	if err != nil {
		return nil, err
	}
	alunoIDs, err := tx.Membros(a.Espaco, t.ID, Aluno)
	if err != nil {
		return nil, err
	}
	profs, err := pessoas(tx, a.Espaco, profIDs)
	if err != nil {
		return nil, err
	}
	mats, err := tx.MateriaisDaTurma(a.Espaco, t.ID)
	if err != nil {
		return nil, err
	}
	total := 0
	for _, m := range mats {
		if visivel(papel, m.Status) {
			total++
		}
	}
	materias, err := tx.MateriasDaTurma(a.Espaco, t.ID)
	if err != nil {
		return nil, err
	}
	out := &Turma{ID: t.ID, Nome: t.Nome, Periodo: t.Periodo, Professores: profs,
		TotalAlunos: len(alunoIDs), TotalMaterias: len(materias), TotalMateriais: total, CriadaEm: t.CriadaEm}
	if papel == Professor {
		out.CodigoConvite = t.CodigoConvite
		if detalhe {
			alunos, err := pessoas(tx, a.Espaco, alunoIDs)
			if err != nil {
				return nil, err
			}
			out.Alunos = &alunos
		}
	}
	return out, nil
}

// ---------- turmas ----------

var rePeriodo = regexp.MustCompile(`^\d{4}\.[12]$`)

func validarTurma(in *TurmaInput) error {
	in.Nome, in.Periodo = strings.TrimSpace(in.Nome), strings.TrimSpace(in.Periodo)
	switch {
	case jsLen(in.Nome) < 2:
		return Invalido("Informe o nome da turma.", "nome")
	case !rePeriodo.MatchString(in.Periodo):
		return Invalido("Período no formato 2026.2.", "periodo")
	}
	return nil
}

// ListarTurmas lista as turmas com vínculo, por nome (ordem alfabética pt-BR).
func (s *Servico) ListarTurmas(ctx context.Context, a *Ator) ([]*Turma, error) {
	out := []*Turma{}
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		turmas, err := tx.TurmasDoUsuario(a.Espaco, a.Usuario.ID)
		if err != nil {
			return err
		}
		for _, t := range turmas {
			papel, err := s.papelNa(tx, a, t.ID)
			if err != nil {
				return err
			}
			dto, err := s.paraTurma(tx, a, t, papel, false)
			if err != nil {
				return err
			}
			out = append(out, dto)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	col := collate.New(language.BrazilianPortuguese)
	sort.SliceStable(out, func(i, j int) bool { return col.CompareString(out[i].Nome, out[j].Nome) < 0 })
	return out, nil
}

// ObterTurma devolve o detalhe (alunos só para professor da turma).
func (s *Servico) ObterTurma(ctx context.Context, a *Ator, id string) (*Turma, error) {
	var out *Turma
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		t, papel, err := s.turmaVisivel(tx, a, id)
		if err != nil {
			return err
		}
		out, err = s.paraTurma(tx, a, t, papel, true)
		return err
	})
	return out, err
}

func novoCodigoUnico(tx *store.Tx, esp string) (string, error) {
	for {
		c := ids.CodigoConvite()
		_, err := tx.TurmaPorCodigo(esp, c)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return c, nil
		}
		if err != nil {
			return "", err
		}
	}
}

// CriarTurma: só professores; o criador vira professor da turma.
func (s *Servico) CriarTurma(ctx context.Context, a *Ator, in TurmaInput) (*Turma, error) {
	if a.Usuario.Papel != Professor {
		return nil, proibido("Somente professores criam turmas.")
	}
	if err := validarTurma(&in); err != nil {
		return nil, err
	}
	var out *Turma
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		codigo, err := novoCodigoUnico(tx, a.Espaco)
		if err != nil {
			return err
		}
		t := &store.Turma{ID: ids.Novo(), Espaco: a.Espaco, Nome: in.Nome, Periodo: in.Periodo,
			CodigoConvite: codigo, CriadaEm: s.agoraISO()}
		if err := tx.InserirTurma(t); err != nil {
			return err
		}
		if err := tx.InserirMembro(a.Espaco, t.ID, a.Usuario.ID, Professor); err != nil {
			return err
		}
		out, err = s.paraTurma(tx, a, t, Professor, false)
		return err
	})
	return out, err
}

// AtualizarTurma: só professor da turma.
func (s *Servico) AtualizarTurma(ctx context.Context, a *Ator, id string, in TurmaInput) (*Turma, error) {
	var out *Turma
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		t, err := s.turmaDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if err := validarTurma(&in); err != nil {
			return err
		}
		t.Nome, t.Periodo = in.Nome, in.Periodo
		if err := tx.AtualizarTurma(t); err != nil {
			return err
		}
		out, err = s.paraTurma(tx, a, t, Professor, false)
		return err
	})
	return out, err
}

// EntrarPorCodigo: só alunos.
func (s *Servico) EntrarPorCodigo(ctx context.Context, a *Ator, codigo string) (*Turma, error) {
	if a.Usuario.Papel != Aluno {
		return nil, proibido("Somente alunos entram em turmas por código.")
	}
	c := strings.ToUpper(strings.TrimSpace(codigo))
	var out *Turma
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		t, err := tx.TurmaPorCodigo(a.Espaco, c)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return NaoEncontrado("Turma com este código não encontrada.")
		}
		if err != nil {
			return err
		}
		papel, err := s.papelNa(tx, a, t.ID)
		if err != nil {
			return err
		}
		if papel == "" {
			if err := tx.InserirMembro(a.Espaco, t.ID, a.Usuario.ID, Aluno); err != nil {
				return err
			}
			papel = Aluno
		}
		out, err = s.paraTurma(tx, a, t, papel, false)
		return err
	})
	return out, err
}

// ---------- aulas ----------

var reData = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

type aulaValida struct {
	dataAula, titulo, descricao string
	numero                      int64
}

func validarAula(in AulaInput) (*aulaValida, error) {
	titulo := strings.TrimSpace(in.Titulo)
	if n := jsLen(titulo); n < 3 || n > 200 {
		return nil, Invalido("O título deve ter de 3 a 200 caracteres.", "titulo")
	}
	if !reData.MatchString(in.DataAula) {
		return nil, Invalido("Informe a data da aula.", "dataAula")
	}
	f, ok := in.Numero.(float64)
	if !ok || f != math.Trunc(f) || f < 1 || f > 1e9 {
		return nil, Invalido("Número da aula inválido.", "numero")
	}
	return &aulaValida{dataAula: in.DataAula, titulo: titulo, descricao: strings.TrimSpace(in.Descricao), numero: int64(f)}, nil
}

func contarPorAula(mats []*store.Material, papel string) map[string]int {
	out := map[string]int{}
	for _, m := range mats {
		if m.AulaID != "" && visivel(papel, m.Status) {
			out[m.AulaID]++
		}
	}
	return out
}

func paraAula(a *store.Aula, total int) *Aula {
	return &Aula{ID: a.ID, TurmaID: a.TurmaID, MateriaID: a.MateriaID, DataAula: a.DataAula, Numero: a.Numero, Titulo: a.Titulo, Descricao: a.Descricao, TotalMateriais: total}
}

// ListarAulas lista por número, com o total de materiais visíveis.
func (s *Servico) ListarAulas(ctx context.Context, a *Ator, materiaID string) ([]*Aula, error) {
	out := []*Aula{}
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, papel, err := s.materiaVisivel(tx, a, materiaID)
		if err != nil {
			return err
		}
		aulas, err := tx.AulasDaMateria(a.Espaco, mt.ID)
		if err != nil {
			return err
		}
		mats, err := tx.MateriaisDaMateria(a.Espaco, mt.ID)
		if err != nil {
			return err
		}
		cont := contarPorAula(mats, papel)
		for _, x := range aulas {
			out = append(out, paraAula(x, cont[x.ID]))
		}
		return nil
	})
	return out, err
}

func msgNumeroDuplicado(n int64) *Erro {
	return conflito(fmt.Sprintf("Já existe a aula %d nesta matéria.", n))
}

// CriarAula: só professor; número único por matéria.
func (s *Servico) CriarAula(ctx context.Context, a *Ator, materiaID string, in AulaInput) (*Aula, error) {
	var out *Aula
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, err := s.materiaDoProfessor(tx, a, materiaID)
		if err != nil {
			return err
		}
		v, err := validarAula(in)
		if err != nil {
			return err
		}
		if usado, err := tx.NumeroEmUso(a.Espaco, mt.ID, v.numero, ""); err != nil {
			return err
		} else if usado {
			return msgNumeroDuplicado(v.numero)
		}
		x := &store.Aula{ID: ids.Novo(), Espaco: a.Espaco, TurmaID: mt.TurmaID, MateriaID: mt.ID, DataAula: v.dataAula, Numero: v.numero, Titulo: v.titulo, Descricao: v.descricao}
		if err := tx.InserirAula(x); err != nil {
			return err
		}
		out = paraAula(x, 0)
		return nil
	})
	return out, err
}

func (s *Servico) aulaDoProfessor(tx *store.Tx, a *Ator, id string) (*store.Aula, error) {
	x, err := tx.AulaPorID(a.Espaco, id)
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, errAula()
	}
	if err != nil {
		return nil, err
	}
	_, err = s.turmaDoProfessor(tx, a, x.TurmaID)
	return x, err
}

// AtualizarAula: só professor; número único por matéria.
func (s *Servico) AtualizarAula(ctx context.Context, a *Ator, id string, in AulaInput) (*Aula, error) {
	var out *Aula
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		x, err := s.aulaDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		v, err := validarAula(in)
		if err != nil {
			return err
		}
		if usado, err := tx.NumeroEmUso(a.Espaco, x.MateriaID, v.numero, x.ID); err != nil {
			return err
		} else if usado {
			return msgNumeroDuplicado(v.numero)
		}
		x.DataAula, x.Numero, x.Titulo, x.Descricao = v.dataAula, v.numero, v.titulo, v.descricao
		if err := tx.AtualizarAula(x); err != nil {
			return err
		}
		mats, err := tx.MateriaisDaMateria(a.Espaco, x.MateriaID)
		if err != nil {
			return err
		}
		out = paraAula(x, contarPorAula(mats, Professor)[x.ID])
		return nil
	})
	return out, err
}

// ExcluirAula: 409 se houver material publicado; os demais ficam sem aula.
func (s *Servico) ExcluirAula(ctx context.Context, a *Ator, id string) error {
	return s.st.Tx(ctx, func(tx *store.Tx) error {
		x, err := s.aulaDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if pub, err := tx.AulaTemPublicado(a.Espaco, x.ID); err != nil {
			return err
		} else if pub {
			return conflito("Esta aula tem materiais publicados. Arquive-os antes de excluir a aula.")
		}
		if err := tx.DesvincularAula(a.Espaco, x.ID); err != nil {
			return err
		}
		return tx.ExcluirAula(a.Espaco, x.ID)
	})
}
