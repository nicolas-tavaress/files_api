// Package seed popula um espaço com os dados de exemplo (turmas, matérias, aulas e materiais).
package seed

import (
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"

	"aulahub/api/internal/ids"
	"aulahub/api/internal/store"
)

// Contas do espaço principal e dos visitantes das salas.
const (
	SenhaPadrao        = "aulahub123"
	EmailProfessor     = "prof@aulahub.dev"
	EmailAluno         = "aluno@aulahub.dev"
	EmailDemoProf      = "professor.visitante@sala.aulahub"
	EmailDemoAluno     = "aluno.visitante@sala.aulahub"
	NomeDemoProf       = "Professor Visitante"
	NomeDemoAluno      = "Aluno Visitante"
	nomeProfPrincipal  = "Prof. Carlos Lima"
	nomeAlunoPrincipal = "Maria Souza"
)

// EmailDemo devolve o email do visitante do papel.
func EmailDemo(papel string) string {
	if papel == "PROFESSOR" {
		return EmailDemoProf
	}
	return EmailDemoAluno
}

var reEscapar = regexp.MustCompile(`([\\()])`)

func limparPdf(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		switch {
		case r >= 0x0300 && r <= 0x036f:
		case r < 0x20 || r > 0x7e:
			b.WriteByte('-')
		default:
			b.WriteRune(r)
		}
	}
	return reEscapar.ReplaceAllString(b.String(), `\$1`)
}

// GerarPdf gera um PDF de uma página com as linhas (mesmo algoritmo do mock).
func GerarPdf(linhas []string) []byte {
	partes := make([]string, len(linhas))
	for i, l := range linhas {
		tam, y := 13, 740
		if i == 0 {
			tam = 22
		} else {
			y = 740 - i*26 - 30
		}
		partes[i] = fmt.Sprintf("BT /F1 %d Tf 60 %d Td (%s) Tj ET", tam, y, limparPdf(l))
	}
	texto := strings.Join(partes, "\n")
	objs := []string{
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(texto), texto),
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
	}
	var pdf strings.Builder
	pdf.WriteString("%PDF-1.4\n")
	offsets := make([]int, len(objs))
	for i, o := range objs {
		offsets[i] = pdf.Len()
		fmt.Fprintf(&pdf, "%d 0 obj\n%s\nendobj\n", i+1, o)
	}
	xref := pdf.Len()
	fmt.Fprintf(&pdf, "xref\n0 %d\n0000000000 65535 f \n", len(objs)+1)
	for _, o := range offsets {
		fmt.Fprintf(&pdf, "%010d 00000 n \n", o)
	}
	fmt.Fprintf(&pdf, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF", len(objs)+1, xref)
	return []byte(pdf.String())
}

type arquivoSeed struct {
	nome   string
	linhas []string // PDF
	texto  string   // ou texto puro
	mime   string
}

type materialSeed struct {
	aula      int
	tipo      string
	titulo    string
	descricao string
	status    string
	link      string
	arquivo   *arquivoSeed
}

type aulaSeed struct{ titulo, descricao string }

type materiaSeed struct {
	nome, descricao string
	aulas           []aulaSeed
	materiais       []materialSeed
}

type turmaSeed struct {
	nome     string
	materias []materiaSeed
}

func pdf(nome string, linhas ...string) *arquivoSeed {
	return &arquivoSeed{nome: nome, linhas: linhas, mime: "application/pdf"}
}

var turmas = []turmaSeed{
	{
		nome: "ADS-3A Noturno",
		materias: []materiaSeed{
			{
				nome: "Banco de Dados II", descricao: "Modelo relacional, normalização e desempenho de consultas.",
				aulas: []aulaSeed{
					{"Modelo relacional e chaves", "Revisão de chaves primárias, estrangeiras e integridade."},
					{"Normalização — 1FN e 2FN", ""},
					{"Normalização — 3ª Forma Normal", "Revisão de 1FN e 2FN e exercícios de 3FN."},
					{"Índices e planos de execução", ""},
				},
				materiais: []materialSeed{
					{aula: 1, tipo: "SLIDE", titulo: "Slides — Aula 01 — Modelo relacional", status: "PUBLICADO",
						arquivo: pdf("aula01-modelo-relacional.pdf", "Aula 01 - Modelo relacional", "Chaves primarias e estrangeiras", "Integridade referencial")},
					{aula: 2, tipo: "ATIVIDADE", titulo: "Lista de exercícios — 1FN e 2FN", descricao: "Resolver os exercícios 1 a 8 antes da próxima aula.", status: "PUBLICADO",
						arquivo: pdf("lista-normalizacao.pdf", "Lista de exercicios", "1. Identifique as dependencias funcionais", "2. Leve a tabela para a 2FN")},
					{aula: 3, tipo: "SLIDE", titulo: "Slides — Aula 03 — 3FN", status: "PUBLICADO",
						arquivo: pdf("aula03-3fn.pdf", "Aula 03 - Terceira Forma Normal", "Dependencias transitivas", "Exemplos e exercicios")},
					{tipo: "RESUMO_PROVA", titulo: "Resumo para a P1", descricao: "Tudo o que cai na P1: modelo relacional e normalização.", status: "PUBLICADO",
						arquivo: pdf("resumo-p1.pdf", "Resumo P1 - Banco de Dados II", "Modelo relacional", "Normalizacao ate a 3FN")},
					{tipo: "LINK", titulo: "Documentação oficial do PostgreSQL", status: "PUBLICADO", link: "https://www.postgresql.org/docs/"},
					{aula: 4, tipo: "SLIDE", titulo: "Slides — Aula 04 — Índices", descricao: "Ainda revisando os exemplos de EXPLAIN.", status: "RASCUNHO",
						arquivo: pdf("aula04-indices.pdf", "Aula 04 - Indices", "B-tree, hash e GIN", "Lendo um EXPLAIN")},
				},
			},
			{
				nome: "Engenharia de Software",
				aulas: []aulaSeed{
					{"Requisitos funcionais e não funcionais", ""},
					{"Histórias de usuário e critérios de aceite", ""},
					{"Scrum na prática", ""},
				},
				materiais: []materialSeed{
					{aula: 1, tipo: "SLIDE", titulo: "Slides — Requisitos", status: "PUBLICADO",
						arquivo: pdf("requisitos.pdf", "Requisitos de software", "Funcionais x nao funcionais", "Como escrever bons requisitos")},
					{aula: 2, tipo: "TRABALHO", titulo: "Trabalho em grupo — backlog do produto", descricao: "Montar o backlog com pelo menos 10 histórias de usuário.", status: "PUBLICADO",
						arquivo: &arquivoSeed{nome: "modelo-backlog.csv", mime: "text/csv",
							texto: "id,historia,criterio_de_aceite,prioridade\n1,Como aluno quero ver os materiais da aula,Vejo a lista em ate 2 cliques,Alta\n"}},
					{aula: 3, tipo: "APOSTILA", titulo: "Apostila — Guia do Scrum", status: "ARQUIVADO",
						arquivo: pdf("guia-scrum.pdf", "Guia do Scrum", "Papeis, eventos e artefatos")},
				},
			},
		},
	},
	{
		nome: "SI-4A Noturno",
		materias: []materiaSeed{
			{
				nome: "Computação em Nuvem",
				aulas: []aulaSeed{
					{"Modelos de serviço: IaaS, PaaS e SaaS", ""},
					{"Contêineres e Docker", ""},
				},
				materiais: []materialSeed{
					{aula: 1, tipo: "SLIDE", titulo: "Slides — Modelos de serviço", status: "PUBLICADO",
						arquivo: pdf("modelos-de-servico.pdf", "Modelos de servico em nuvem", "IaaS, PaaS e SaaS", "Exemplos de mercado")},
					{aula: 2, tipo: "ATIVIDADE", titulo: "Laboratório — primeiro Dockerfile", status: "PUBLICADO",
						arquivo: &arquivoSeed{nome: "Dockerfile.md", mime: "text/markdown",
							texto: "# Laboratório\n\n```dockerfile\nFROM nginx:alpine\nCOPY . /usr/share/nginx/html\n```\n"}},
				},
			},
			{
				nome: "Segurança da Informação", descricao: "Fundamentos de segurança, criptografia e boas práticas.",
				aulas: []aulaSeed{
					{"Pilares da segurança: confidencialidade, integridade e disponibilidade", ""},
				},
				materiais: []materialSeed{
					{aula: 1, tipo: "SLIDE", titulo: "Slides — Pilares da segurança", status: "PUBLICADO",
						arquivo: pdf("pilares-seguranca.pdf", "Pilares da seguranca", "Confidencialidade, integridade e disponibilidade", "Exemplos de ataques")},
				},
			},
		},
	},
}

var alunosExtras = []string{"Ana Beatriz Rocha", "João Pedro Alves", "Larissa Mendes", "Rafael Nogueira", "Camila Duarte"}

func diasAtras(agora time.Time, n int) string {
	return agora.Local().AddDate(0, 0, -n).Format("2006-01-02")
}

func isoDiasAtras(agora time.Time, n, hora int) string {
	d := agora.Local().AddDate(0, 0, -n)
	d = time.Date(d.Year(), d.Month(), d.Day(), hora, 15, 0, 0, time.Local)
	return ids.ISO(d)
}

func primeiroNomeMinusculo(nome string) string {
	return strings.ToLower(strings.FieldsFunc(nome, unicode.IsSpace)[0])
}

// Popular cria usuários, turmas, matérias, aulas, materiais e arquivos no espaço.
// demo=true cria os visitantes da sala (sem senha); senão as contas de teste
// com senhaHash. Os arquivos gravados em disco são devolvidos em gravados
// (espaço, id) para limpeza se a transação falhar.
func Popular(tx *store.Tx, espaco string, demo bool, agora time.Time, senhaHash string) error {
	criado := ids.ISO(agora)
	prof := &store.Usuario{ID: ids.Novo(), Espaco: espaco, Nome: nomeProfPrincipal, Email: EmailProfessor, Papel: "PROFESSOR", SenhaHash: senhaHash, CriadoEm: criado}
	aluno := &store.Usuario{ID: ids.Novo(), Espaco: espaco, Nome: nomeAlunoPrincipal, Email: EmailAluno, Papel: "ALUNO", SenhaHash: senhaHash, CriadoEm: criado}
	if demo {
		prof.Nome, prof.Email, prof.SenhaHash = NomeDemoProf, EmailDemoProf, ""
		aluno.Nome, aluno.Email, aluno.SenhaHash = NomeDemoAluno, EmailDemoAluno, ""
	}
	usuarios := []*store.Usuario{prof, aluno}
	var extras []*store.Usuario
	for _, nome := range alunosExtras {
		u := &store.Usuario{ID: ids.Novo(), Espaco: espaco, Nome: nome, Email: primeiroNomeMinusculo(nome) + "@exemplo.edu", Papel: "ALUNO", CriadoEm: criado}
		extras = append(extras, u)
		usuarios = append(usuarios, u)
	}
	for _, u := range usuarios {
		if err := tx.InserirUsuario(u); err != nil {
			return err
		}
	}

	codigos := map[string]bool{}
	for ti, t := range turmas {
		codigo := ids.CodigoConvite()
		for codigos[codigo] {
			codigo = ids.CodigoConvite()
		}
		codigos[codigo] = true
		turma := &store.Turma{ID: ids.Novo(), Espaco: espaco, Nome: t.nome, Periodo: "2026.2", CodigoConvite: codigo, CriadaEm: criado}
		if err := tx.InserirTurma(turma); err != nil {
			return err
		}
		if err := tx.InserirMembro(espaco, turma.ID, prof.ID, "PROFESSOR"); err != nil {
			return err
		}
		membros := append([]*store.Usuario{aluno}, extras[:min(3+ti, len(extras))]...)
		for _, a := range membros {
			if err := tx.InserirMembro(espaco, turma.ID, a.ID, "ALUNO"); err != nil {
				return err
			}
		}
		for _, mt := range t.materias {
			if err := popularMateria(tx, espaco, turma, mt, prof.ID, agora, criado); err != nil {
				return err
			}
		}
	}
	return nil
}

func popularMateria(tx *store.Tx, espaco string, turma *store.Turma, mt materiaSeed, profID string, agora time.Time, criado string) error {
	materia := &store.Materia{ID: ids.Novo(), Espaco: espaco, TurmaID: turma.ID, Nome: mt.nome, Descricao: mt.descricao, CriadaEm: criado}
	if err := tx.InserirMateria(materia); err != nil {
		return err
	}
	var aulas []*store.Aula
	for ai, a := range mt.aulas {
		aula := &store.Aula{ID: ids.Novo(), Espaco: espaco, TurmaID: turma.ID, MateriaID: materia.ID, DataAula: diasAtras(agora, (len(mt.aulas)-ai)*7-3),
			Numero: int64(ai + 1), Titulo: a.titulo, Descricao: a.descricao}
		if err := tx.InserirAula(aula); err != nil {
			return err
		}
		aulas = append(aulas, aula)
	}

	for mi, m := range mt.materiais {
		diasPub := 2
		aulaID := ""
		if m.aula > 0 {
			aulaID = aulas[m.aula-1].ID
			diasPub = (len(mt.aulas)-(m.aula-1))*7 - 3
		}
		criadoM := isoDiasAtras(agora, diasPub, 21)
		mat := &store.Material{ID: ids.Novo(), Espaco: espaco, TurmaID: turma.ID, MateriaID: materia.ID, AulaID: aulaID, Tipo: m.tipo, Titulo: m.titulo,
			Descricao: m.descricao, LinkExterno: m.link, Status: m.status, AutorID: profID, CriadoEm: criadoM, AtualizadoEm: criadoM}
		if m.status != "RASCUNHO" {
			mat.PublicadoEm = isoDiasAtras(agora, diasPub, 22+mi%2)
		}
		if err := tx.InserirMaterial(mat); err != nil {
			return err
		}
		if m.arquivo == nil {
			continue
		}
		var dados []byte
		if m.arquivo.linhas != nil {
			l := append([]string{m.arquivo.linhas[0], mt.nome + " - " + turma.Nome}, m.arquivo.linhas[1:]...)
			dados = GerarPdf(l)
		} else {
			dados = []byte(m.arquivo.texto)
		}
		// Arquivos de exemplo são pequenos: ficam no próprio banco.
		anexo := &store.Anexo{ID: ids.Novo(), Espaco: espaco, MaterialID: mat.ID, NomeOriginal: m.arquivo.nome,
			MimeType: m.arquivo.mime, TamanhoBytes: int64(len(dados)), EnviadoEm: criadoM, Armazenamento: store.ArmazenamentoBanco}
		if err := tx.InserirAnexo(anexo); err != nil {
			return err
		}
		if err := tx.InserirBlob(espaco, anexo.ID, dados); err != nil {
			return err
		}
	}
	return nil
}
