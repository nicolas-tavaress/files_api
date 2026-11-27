package servico

import (
	"context"
	"sort"
	"strings"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"

	"aulahub/api/internal/store"
)

// Tipos de resultado da busca global.
const (
	BuscaTurma    = "TURMA"
	BuscaMateria  = "MATERIA"
	BuscaMaterial = "MATERIAL"
)

// Limites da busca global.
const (
	BuscaMinimo      = 2
	BuscaMaxTotal    = 20
	BuscaMaxTurmas   = 5
	BuscaMaxMaterias = 7
)

// ResultadoBusca é um item da busca global.
type ResultadoBusca struct {
	Tipo         string `json:"tipo"`
	ID           string `json:"id"`
	Titulo       string `json:"titulo"`
	Caminho      string `json:"caminho"`
	TipoMaterial string `json:"tipoMaterial,omitempty"`
	Status       string `json:"status,omitempty"`
}

// candidato guarda o resultado e se o título começa com o termo.
type candidato struct {
	r       ResultadoBusca
	prefixo bool
}

// Buscar procura turmas (nome), matérias (nome e descrição) e materiais
// (título, descrição e nomes dos anexos) visíveis ao ator, sem acento nem
// caixa. Termo com menos de 2 caracteres devolve lista vazia.
func (s *Servico) Buscar(ctx context.Context, a *Ator, termo string) ([]ResultadoBusca, error) {
	out := []ResultadoBusca{}
	q := Normalizar(strings.TrimSpace(termo))
	if len([]rune(q)) < BuscaMinimo {
		return out, nil
	}
	casa := func(partes ...string) bool { return strings.Contains(Normalizar(strings.Join(partes, "\n")), q) }
	novo := func(r ResultadoBusca) candidato {
		return candidato{r: r, prefixo: strings.HasPrefix(Normalizar(r.Titulo), q)}
	}
	var turmas, materias, materiais []candidato
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		lista, err := tx.TurmasDoUsuario(a.Espaco, a.Usuario.ID)
		if err != nil {
			return err
		}
		for _, t := range lista {
			papel, err := s.papelNa(tx, a, t.ID)
			if err != nil {
				return err
			}
			if papel == "" {
				continue
			}
			if casa(t.Nome) {
				turmas = append(turmas, novo(ResultadoBusca{Tipo: BuscaTurma, ID: t.ID, Titulo: t.Nome, Caminho: t.Periodo}))
			}
			mts, err := tx.MateriasDaTurma(a.Espaco, t.ID)
			if err != nil {
				return err
			}
			nomeMateria := map[string]string{}
			for _, mt := range mts {
				nomeMateria[mt.ID] = mt.Nome
				if casa(mt.Nome, mt.Descricao) {
					materias = append(materias, novo(ResultadoBusca{Tipo: BuscaMateria, ID: mt.ID, Titulo: mt.Nome, Caminho: t.Nome}))
				}
			}
			mats, err := tx.MateriaisDaTurma(a.Espaco, t.ID)
			if err != nil {
				return err
			}
			anexos := map[string][]*store.Anexo{}
			for _, mt := range mts {
				porMaterial, err := tx.AnexosDaMateria(a.Espaco, mt.ID)
				if err != nil {
					return err
				}
				for k, v := range porMaterial {
					anexos[k] = v
				}
			}
			for _, m := range mats {
				if !visivel(papel, m.Status) {
					continue
				}
				partes := []string{m.Titulo, m.Descricao}
				for _, x := range anexos[m.ID] {
					partes = append(partes, x.NomeOriginal)
				}
				if !casa(partes...) {
					continue
				}
				r := ResultadoBusca{Tipo: BuscaMaterial, ID: m.ID, Titulo: m.Titulo,
					Caminho: t.Nome + " › " + nomeMateria[m.MateriaID], TipoMaterial: m.Tipo}
				if papel == Professor {
					r.Status = m.Status
				}
				materiais = append(materiais, novo(r))
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	col := collate.New(language.BrazilianPortuguese)
	ordenar := func(l []candidato) {
		sort.SliceStable(l, func(i, j int) bool {
			if l[i].prefixo != l[j].prefixo {
				return l[i].prefixo
			}
			return col.CompareString(l[i].r.Titulo, l[j].r.Titulo) < 0
		})
	}
	ordenar(turmas)
	ordenar(materias)
	ordenar(materiais)
	juntar := func(l []candidato, max int) {
		for _, c := range l {
			if max <= 0 || len(out) >= BuscaMaxTotal {
				return
			}
			out = append(out, c.r)
			max--
		}
	}
	juntar(turmas, BuscaMaxTurmas)
	juntar(materias, BuscaMaxMaterias)
	juntar(materiais, BuscaMaxTotal)
	return out, nil
}
