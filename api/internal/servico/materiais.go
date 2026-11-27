package servico

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"sort"
	"strings"

	"aulahub/api/internal/arquivos"
	"aulahub/api/internal/ids"
	"aulahub/api/internal/store"
)

// ---------- vínculo ----------

func (s *Servico) materialVisivel(tx *store.Tx, a *Ator, id string) (*store.Material, string, error) {
	m, err := tx.MaterialPorID(a.Espaco, id)
	if errors.Is(err, store.ErrNaoEncontrado) {
		return nil, "", errMaterial()
	}
	if err != nil {
		return nil, "", err
	}
	papel, err := s.papelNa(tx, a, m.TurmaID)
	if err != nil {
		return nil, "", err
	}
	if papel == "" || !visivel(papel, m.Status) {
		return nil, "", errMaterial()
	}
	return m, papel, nil
}

func (s *Servico) materialDoProfessor(tx *store.Tx, a *Ator, id string) (*store.Material, error) {
	m, papel, err := s.materialVisivel(tx, a, id)
	if err != nil {
		return nil, err
	}
	if papel != Professor {
		return nil, proibido("Somente professores da turma podem alterar materiais.")
	}
	return m, nil
}

// ExigirProfessorDoMaterial é usado antes de receber uploads.
func (s *Servico) ExigirProfessorDoMaterial(ctx context.Context, a *Ator, id string) error {
	return s.st.Tx(ctx, func(tx *store.Tx) error {
		_, err := s.materialDoProfessor(tx, a, id)
		return err
	})
}

// ---------- mapeamentos ----------

func paraAnexos(lista []*store.Anexo) []Anexo {
	out := make([]Anexo, 0, len(lista))
	for _, x := range lista {
		out = append(out, Anexo{ID: x.ID, NomeOriginal: x.NomeOriginal, MimeType: x.MimeType, TamanhoBytes: x.TamanhoBytes, EnviadoEm: x.EnviadoEm})
	}
	return out
}

func paraMaterial(m *store.Material, autor PessoaResumo, anexos []*store.Anexo) *Material {
	return &Material{ID: m.ID, TurmaID: m.TurmaID, MateriaID: m.MateriaID, AulaID: m.AulaID, Tipo: m.Tipo, Titulo: m.Titulo, Descricao: m.Descricao,
		LinkExterno: m.LinkExterno, Status: m.Status, PublicadoEm: m.PublicadoEm, Autor: autor, Anexos: paraAnexos(anexos),
		CriadoEm: m.CriadoEm, AtualizadoEm: m.AtualizadoEm}
}

func (s *Servico) carregarMaterial(tx *store.Tx, esp string, m *store.Material) (*Material, error) {
	autor, err := pessoas(tx, esp, []string{m.AutorID})
	if err != nil {
		return nil, err
	}
	anexos, err := tx.AnexosDoMaterial(esp, m.ID)
	if err != nil {
		return nil, err
	}
	return paraMaterial(m, autor[0], anexos), nil
}

// ---------- validações ----------

func validarMaterial(tx *store.Tx, esp, materiaID string, in MaterialInput) error {
	titulo := strings.TrimSpace(in.Titulo)
	if n := jsLen(titulo); n < 3 || n > 200 {
		return Invalido("O título deve ter de 3 a 200 caracteres.", "titulo")
	}
	if !contem(TiposMaterial, in.Tipo) {
		return Invalido("Tipo de material inválido.", "tipo")
	}
	if jsLen(in.Descricao) > 5000 {
		return Invalido("A descrição pode ter até 5.000 caracteres.", "descricao")
	}
	if in.Tipo == "LINK" && in.LinkExterno == "" {
		return Invalido("Informe o link.", "linkExterno")
	}
	if in.LinkExterno != "" {
		u, err := url.Parse(strings.TrimSpace(in.LinkExterno))
		if err != nil || u.Scheme != "https" || u.Host == "" {
			return Invalido("O link precisa começar com https://", "linkExterno")
		}
	}
	if in.AulaID != "" {
		aula, err := tx.AulaPorID(esp, in.AulaID)
		if errors.Is(err, store.ErrNaoEncontrado) || (err == nil && aula.MateriaID != materiaID) {
			return Invalido("Aula não pertence a esta matéria.", "aulaId")
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func validarArquivos(lista []*arquivos.Recebido) error {
	if len(lista) > arquivos.MaxArquivosPorEnvio {
		return Invalido(fmt.Sprintf("Envie no máximo %d arquivos por vez.", arquivos.MaxArquivosPorEnvio), "arquivos")
	}
	for _, r := range lista {
		if r.Erro != "" {
			return Invalido(r.Erro, "arquivos")
		}
	}
	return nil
}

const msgPublicarSemConteudo = "Para publicar, adicione pelo menos um arquivo ou um link."

// gravarAnexos registra os anexos. Armazenamento híbrido: arquivos de até
// LimiteBlob vão para o banco (BLOB, na mesma transação); os maiores são
// movidos do temporário para o disco. movidos recebe os ids gravados em disco
// (para limpeza se a transação falhar).
func (s *Servico) gravarAnexos(tx *store.Tx, esp, materialID string, lista []*arquivos.Recebido, movidos *[]string) error {
	for _, r := range lista {
		x := &store.Anexo{ID: ids.Novo(), Espaco: esp, MaterialID: materialID, NomeOriginal: r.Nome, MimeType: r.Mime,
			TamanhoBytes: r.Tamanho, EnviadoEm: s.agoraISO()}
		if r.Tamanho <= s.LimiteBlob {
			dados, err := os.ReadFile(r.Temp)
			if err != nil {
				return err
			}
			x.Armazenamento = store.ArmazenamentoBanco
			if err := tx.InserirAnexo(x); err != nil {
				return err
			}
			if err := tx.InserirBlob(esp, x.ID, dados); err != nil {
				return err
			}
			r.Descartar()
			continue
		}
		x.Armazenamento = store.ArmazenamentoDisco
		if err := s.disco.Mover(esp, x.ID, r.Temp); err != nil {
			return err
		}
		r.Temp = ""
		*movidos = append(*movidos, x.ID)
		if err := tx.InserirAnexo(x); err != nil {
			return err
		}
	}
	return nil
}

// removerDoDisco apaga do disco os anexos guardados lá (os do banco somem com
// a linha, por cascata).
func (s *Servico) removerDoDisco(esp string, anexos ...*store.Anexo) {
	for _, x := range anexos {
		if x.Armazenamento == store.ArmazenamentoDisco {
			s.disco.Remover(esp, x.ID)
		}
	}
}

// comArquivos roda fn numa transação e, se falhar, apaga os arquivos já movidos.
func (s *Servico) comArquivos(ctx context.Context, esp string, fn func(tx *store.Tx, movidos *[]string) error) error {
	var movidos []string
	err := s.st.Tx(ctx, func(tx *store.Tx) error { return fn(tx, &movidos) })
	if err != nil {
		for _, id := range movidos {
			s.disco.Remover(esp, id)
		}
	}
	return err
}

// ---------- operações ----------

// ListarMateriais aplica filtros e busca (sem acento/caixa em título,
// descrição e nomes de anexos); mais recentes primeiro.
func (s *Servico) ListarMateriais(ctx context.Context, a *Ator, materiaID string, f FiltrosMaterial) ([]*Material, error) {
	out := []*Material{}
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		mt, papel, err := s.materiaVisivel(tx, a, materiaID)
		if err != nil {
			return err
		}
		mats, err := tx.MateriaisDaMateria(a.Espaco, mt.ID)
		if err != nil {
			return err
		}
		anexos, err := tx.AnexosDaMateria(a.Espaco, mt.ID)
		if err != nil {
			return err
		}
		q := Normalizar(strings.TrimSpace(f.Q))
		var filtrados []*store.Material
		for _, m := range mats {
			if !visivel(papel, m.Status) || (f.AulaID != "" && m.AulaID != f.AulaID) ||
				(f.Tipo != "" && m.Tipo != f.Tipo) || (f.Status != "" && m.Status != f.Status) {
				continue
			}
			if q != "" {
				partes := []string{m.Titulo, m.Descricao}
				for _, x := range anexos[m.ID] {
					partes = append(partes, x.NomeOriginal)
				}
				if !strings.Contains(Normalizar(strings.Join(partes, " ")), q) {
					continue
				}
			}
			filtrados = append(filtrados, m)
		}
		chave := func(m *store.Material) string {
			if m.PublicadoEm != "" {
				return m.PublicadoEm
			}
			return m.AtualizadoEm
		}
		sort.SliceStable(filtrados, func(i, j int) bool { return chave(filtrados[i]) > chave(filtrados[j]) })
		autores := []string{}
		for _, m := range filtrados {
			autores = append(autores, m.AutorID)
		}
		nomes, err := pessoas(tx, a.Espaco, autores)
		if err != nil {
			return err
		}
		for i, m := range filtrados {
			out = append(out, paraMaterial(m, nomes[i], anexos[m.ID]))
		}
		return nil
	})
	return out, err
}

// ObterMaterial: aluno só vê PUBLICADO (senão 404).
func (s *Servico) ObterMaterial(ctx context.Context, a *Ator, id string) (*Material, error) {
	var out *Material
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, _, err := s.materialVisivel(tx, a, id)
		if err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// CriarMaterial cria em RASCUNHO ou já publica (acao = PUBLICAR).
func (s *Servico) CriarMaterial(ctx context.Context, a *Ator, materiaID string, in MaterialInput, acao string, lista []*arquivos.Recebido) (*Material, error) {
	var out *Material
	err := s.comArquivos(ctx, a.Espaco, func(tx *store.Tx, movidos *[]string) error {
		mt, err := s.materiaDoProfessor(tx, a, materiaID)
		if err != nil {
			return err
		}
		if err := validarMaterial(tx, a.Espaco, mt.ID, in); err != nil {
			return err
		}
		if err := validarArquivos(lista); err != nil {
			return err
		}
		if acao != "" && acao != "RASCUNHO" && acao != "PUBLICAR" {
			return Invalido("Ação inválida.", "acao")
		}
		agora := s.agoraISO()
		m := &store.Material{ID: ids.Novo(), Espaco: a.Espaco, TurmaID: mt.TurmaID, MateriaID: mt.ID, AulaID: in.AulaID, Tipo: in.Tipo,
			Titulo: strings.TrimSpace(in.Titulo), Descricao: strings.TrimSpace(in.Descricao), LinkExterno: strings.TrimSpace(in.LinkExterno),
			Status: Rascunho, AutorID: a.Usuario.ID, CriadoEm: agora, AtualizadoEm: agora}
		if acao == "PUBLICAR" {
			if len(lista) == 0 && m.LinkExterno == "" {
				return Invalido(msgPublicarSemConteudo, "")
			}
			m.Status, m.PublicadoEm = Publicado, agora
		}
		if err := tx.InserirMaterial(m); err != nil {
			return err
		}
		if err := s.gravarAnexos(tx, a.Espaco, m.ID, lista, movidos); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// AtualizarMaterial altera os metadados.
func (s *Servico) AtualizarMaterial(ctx context.Context, a *Ator, id string, in MaterialInput) (*Material, error) {
	var out *Material
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, err := s.materialDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if err := validarMaterial(tx, a.Espaco, m.MateriaID, in); err != nil {
			return err
		}
		link := strings.TrimSpace(in.LinkExterno)
		if m.Status == Publicado && link == "" {
			anexos, err := tx.AnexosDoMaterial(a.Espaco, m.ID)
			if err != nil {
				return err
			}
			if len(anexos) == 0 {
				return Invalido("Material publicado precisa de um arquivo ou link.", "linkExterno")
			}
		}
		m.AulaID, m.Tipo, m.Titulo, m.Descricao, m.LinkExterno = in.AulaID, in.Tipo, strings.TrimSpace(in.Titulo), strings.TrimSpace(in.Descricao), link
		m.AtualizadoEm = s.agoraISO()
		if err := tx.AtualizarMaterial(m); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// Publicar: RASCUNHO|ARQUIVADO → PUBLICADO; exige anexo ou link.
func (s *Servico) Publicar(ctx context.Context, a *Ator, id string) (*Material, error) {
	var out *Material
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, err := s.materialDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if m.Status == Publicado {
			return conflito("Este material já está publicado.")
		}
		anexos, err := tx.AnexosDoMaterial(a.Espaco, m.ID)
		if err != nil {
			return err
		}
		if len(anexos) == 0 && m.LinkExterno == "" {
			return Invalido(msgPublicarSemConteudo, "")
		}
		m.Status, m.PublicadoEm = Publicado, s.agoraISO()
		m.AtualizadoEm = m.PublicadoEm
		if err := tx.AtualizarMaterial(m); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// Arquivar: só de PUBLICADO.
func (s *Servico) Arquivar(ctx context.Context, a *Ator, id string) (*Material, error) {
	var out *Material
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, err := s.materialDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if m.Status != Publicado {
			return conflito("Só é possível arquivar materiais publicados.")
		}
		m.Status, m.AtualizadoEm = Arquivado, s.agoraISO()
		if err := tx.AtualizarMaterial(m); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// ExcluirMaterial: só RASCUNHO ou ARQUIVADO; apaga os arquivos do disco.
func (s *Servico) ExcluirMaterial(ctx context.Context, a *Ator, id string) error {
	var anexos []*store.Anexo
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, err := s.materialDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if m.Status == Publicado {
			return conflito("Arquive o material antes de excluí-lo.")
		}
		if anexos, err = tx.AnexosDoMaterial(a.Espaco, m.ID); err != nil {
			return err
		}
		return tx.ExcluirMaterial(a.Espaco, m.ID)
	})
	if err != nil {
		return err
	}
	s.removerDoDisco(a.Espaco, anexos...)
	return nil
}

// AdicionarAnexos inclui arquivos num material existente.
func (s *Servico) AdicionarAnexos(ctx context.Context, a *Ator, id string, lista []*arquivos.Recebido) (*Material, error) {
	var out *Material
	err := s.comArquivos(ctx, a.Espaco, func(tx *store.Tx, movidos *[]string) error {
		m, err := s.materialDoProfessor(tx, a, id)
		if err != nil {
			return err
		}
		if len(lista) == 0 {
			return Invalido("Selecione pelo menos um arquivo.", "arquivos")
		}
		if err := validarArquivos(lista); err != nil {
			return err
		}
		if err := s.gravarAnexos(tx, a.Espaco, m.ID, lista, movidos); err != nil {
			return err
		}
		m.AtualizadoEm = s.agoraISO()
		if err := tx.AtualizarMaterial(m); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	return out, err
}

// RemoverAnexo tira um arquivo; publicado sem link não pode ficar sem arquivo.
func (s *Servico) RemoverAnexo(ctx context.Context, a *Ator, materialID, anexoID string) (*Material, error) {
	var out *Material
	var x *store.Anexo
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		m, err := s.materialDoProfessor(tx, a, materialID)
		if err != nil {
			return err
		}
		x, err = tx.AnexoPorID(a.Espaco, anexoID)
		if errors.Is(err, store.ErrNaoEncontrado) || (err == nil && x.MaterialID != m.ID) {
			return errArquivo()
		}
		if err != nil {
			return err
		}
		anexos, err := tx.AnexosDoMaterial(a.Espaco, m.ID)
		if err != nil {
			return err
		}
		if m.Status == Publicado && len(anexos) <= 1 && m.LinkExterno == "" {
			return Invalido("Material publicado precisa de pelo menos um arquivo ou link. Arquive-o antes.", "")
		}
		if err := tx.ExcluirAnexo(a.Espaco, x.ID); err != nil {
			return err
		}
		m.AtualizadoEm = s.agoraISO()
		if err := tx.AtualizarMaterial(m); err != nil {
			return err
		}
		out, err = s.carregarMaterial(tx, a.Espaco, m)
		return err
	})
	if err != nil {
		return nil, err
	}
	s.removerDoDisco(a.Espaco, x)
	return out, nil
}

// blobLeitor adapta o conteúdo de um BLOB para io.ReadSeekCloser.
type blobLeitor struct{ *bytes.Reader }

func (blobLeitor) Close() error { return nil }

// AbrirAnexo confere vínculo/visibilidade e abre o conteúdo para download:
// do banco (BLOB) ou do disco, conforme o armazenamento do anexo.
func (s *Servico) AbrirAnexo(ctx context.Context, a *Ator, id string) (*store.Anexo, io.ReadSeekCloser, error) {
	var x *store.Anexo
	var dados []byte
	err := s.st.Tx(ctx, func(tx *store.Tx) error {
		var err error
		x, err = tx.AnexoPorID(a.Espaco, id)
		if errors.Is(err, store.ErrNaoEncontrado) {
			return errArquivo()
		}
		if err != nil {
			return err
		}
		if _, _, err := s.materialVisivel(tx, a, x.MaterialID); err != nil {
			var e *Erro
			if errors.As(err, &e) && e.Status == 404 {
				return errArquivo()
			}
			return err
		}
		if x.Armazenamento == store.ArmazenamentoBanco {
			dados, err = tx.LerBlob(a.Espaco, x.ID)
			if errors.Is(err, store.ErrNaoEncontrado) {
				return errArquivo()
			}
			return err
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	if x.Armazenamento == store.ArmazenamentoBanco {
		return x, blobLeitor{bytes.NewReader(dados)}, nil
	}
	f, err := s.disco.Abrir(a.Espaco, x.ID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil, errArquivo()
		}
		return nil, nil, err
	}
	return x, f, nil
}
