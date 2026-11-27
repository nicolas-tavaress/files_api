package servico

import (
	"context"
	"errors"
	"sort"
	"strings"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"

	"aulahub/api/internal/ids"
	"aulahub/api/internal/store"
)

// ---------- vínculo ----------

// materiaVisivel: o acesso é decidido pelo vínculo com a turma da matéria
// (sem vínculo → 404).
func (s *Servico) materiaVisivel(tx *store.Tx, a *Ator, id string) (*store.Materia, string, error) {
	mt, err := tx.MateriaPorID(a.Espaco, id)
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, "", errMateria()
	}
	if err != nil {
		return nil, "", err
	}
	papel, err := s.papelNa(tx, a, mt.TurmaID)
	if err != nil {
		return nil, "", err
	}
	if papel == "" {
		return nil, "", errMateria()
	}
	return mt, papel, nil
}

func (s *Servico) materiaDoProfessor(tx *store.Tx, a *Ator, id string) (*store.Materia, error) {
	mt, papel, err := s.materiaVisivel(tx, a, id)
	if err != nil {
		return nil, err
	}
	if papel != Professor {
		return nil, proibido("Somente professores da turma podem fazer isso.")
	}
	return mt, nil
}

// ExigirProfessorDaMateria é usado antes de receber uploads.
func (s *Servico) ExigirProfessorDaMateria(ctx context.Context, a *Ator, materiaID string) error {
	return s.st.Tx(ctx, func(tx *store.Tx) error {
		_, err := s.materiaDoProfessor(tx, a, materiaID)
		return err
	})
}

// ---------- mapeamentos ----------

// paraMaterias monta as matérias com os totais (materiais só os visíveis ao papel).
func paraMaterias(tx *store.Tx, esp, turmaID, papel string, lista []*store.Materia) ([]*Materia, error) {
	aulas, err := tx.ContarAulasPorMateria(esp, turmaID)
	if err != nil {
		return nil, err
	}
	mats, err := tx.MateriaisDaTurma(esp, turmaID)
	if err != nil {
		return nil, err
	}
	totMats := map[string]int{}
	for _, m := range mats {
		if visivel(papel, m.Status) {
			totMats[m.MateriaID]++
		}
	}
	out := make([]*Materia, 0, len(lista))
	for _, x := range lista {
		out = append(out, &Materia{ID: x.ID, TurmaID: x.TurmaID, Nome: x.Nome, Descricao: x.Descricao,
			TotalAulas: aulas[x.ID], TotalMateriais: totMats[x.ID], CriadaEm: x.CriadaEm})
	}
	return out, nil
}

func paraMateria(tx *store.Tx, esp, papel string, x *store.Materia) (*Materia, error) {
	out, err := paraMaterias(tx, esp, x.TurmaID, papel, []*store.Materia{x})
	if err != nil {
		return nil, err
	}
	return out[0], nil
}

// ---------- validação ----------

func validarMateria(tx *store.Tx, esp, turmaID, excetoID string, in *MateriaInput) error {
	in.Nome, in.Descricao = strings.TrimSpace(in.Nome), strings.TrimSpace(in.Descricao)
	if n := jsLen(in.Nome); n < 2 || n > 120 {
		return Invalido("O nome da matéria deve ter de 2 a 120 caracteres.", "nome")
	}
	if jsLen(in.Descricao) > 2000 {
		return Invalido("A descrição pode ter até 2.000 caracteres.", "descricao")
	}
	existentes, err := tx.MateriasDaTurma(esp, turmaID)
	if err != nil {
		return err
	}
	nome := strings.ToLower(in.Nome)
	for _, x := range existentes {
		if x.ID != excetoID && strings.ToLower(x.Nome) == nome {
			return conflito("Já existe uma matéria com este nome nesta turma.")
		}
	}
	return nil
}

// ---------- operações ----------

// ListarMaterias lista as matérias da turma por nome (ordem alfabética pt-BR).
func (s *Servico) ListarMaterias(ctx context.Context, a *Ator, turmaID string) ([]*Materia, error) {
	out := []*Materia{}
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		t, papel, err := s.turmaVisivel(tx, a, turmaID)
		if err != nil {
			return err
		}
		lista, err := tx.MateriasDaTurma(a.Espaco, t.ID)
		if err != nil {
			return err
		}
		out, err = paraMaterias(tx, a.Espaco, t.ID, papel, lista)
		return err
	})
	if err != nil {
		return nil, err
	}
	col := collate.New(language.BrazilianPortuguese)
	sort.SliceStable(out, func(i, j int) bool { return col.CompareString(out[i].Nome, out[j].Nome) < 0 })
	return out, nil
}

// ObterMateria devolve a matéria com a turma dela.
func (s *Servico) ObterMateria(ctx context.Context, a *Ator, id string) (*Materia, error) {
	var out *Materia
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, papel, err := s.materiaVisivel(tx, a, id)
		if err != nil {
			return err
		}
		t, err := tx.TurmaPorID(a.Espaco, mt.TurmaID)
		if err != nil {
			return err
		}
		if out, err = paraMateria(tx, a.Espaco, papel, mt); err != nil {
			return err
		}
		out.Turma = &TurmaResumo{ID: t.ID, Nome: t.Nome, Periodo: t.Periodo}
		return nil
	})
	return out, err
}

// CriarMateria: só professor da turma; nome único na turma (sem caixa).
func (s *Servico) CriarMateria(ctx context.Context, a *Ator, turmaID string, in MateriaInput) (*Materia, error) {
	var out *Materia
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		t, err := s.turmaDoProfessor(tx, a, turmaID)
		if err != nil {
			return err
		}
		if err := validarMateria(tx, a.Espaco, t.ID, "", &in); err != nil {
			return err
		}
		x := &store.Materia{ID: ids.Novo(), Espaco: a.Espaco, TurmaID: t.ID, Nome: in.Nome, Descricao: in.Descricao, CriadaEm: s.agoraISO()}
		if err := tx.InserirMateria(x); err != nil {
			return err
		}
		out = &Materia{ID: x.ID, TurmaID: x.TurmaID, Nome: x.Nome, Descricao: x.Descricao, CriadaEm: x.CriadaEm}
		return nil
	})
	return out, err
}

// AtualizarMateria: só professor da turma.
func (s *Servico) AtualizarMateria(ctx context.Context, a *Ator, id string, in MateriaInput) (*Materia, error) {
	var out *Materia
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, err := s.materiaDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if err := validarMateria(tx, a.Espaco, mt.TurmaID, mt.ID, &in); err != nil {
			return err
		}
		mt.Nome, mt.Descricao = in.Nome, in.Descricao
		if err := tx.AtualizarMateria(mt); err != nil {
			return err
		}
		out, err = paraMateria(tx, a.Espaco, Professor, mt)
		return err
	})
	return out, err
}

// ExcluirMateria: 409 se houver material publicado; senão apaga aulas,
// materiais e anexos (BLOBs por cascata, arquivos do disco depois do COMMIT).
func (s *Servico) ExcluirMateria(ctx context.Context, a *Ator, id string) error {
	var anexos []*store.Anexo
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, err := s.materiaDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if pub, err := tx.MateriaTemPublicado(a.Espaco, mt.ID); err != nil {
			return err
		} else if pub {
			return conflito("Esta matéria tem materiais publicados. Arquive-os antes de excluir a matéria.")
		}
		porMaterial, err := tx.AnexosDaMateria(a.Espaco, mt.ID)
		if err != nil {
			return err
		}
		for _, l := range porMaterial {
			anexos = append(anexos, l...)
		}
		return tx.ExcluirMateria(a.Espaco, mt.ID)
	})
	if err != nil {
		return err
	}
	s.removerDoDisco(a.Espaco, anexos...)
	return nil
}
