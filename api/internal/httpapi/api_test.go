package httpapi

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"aulahub/api/internal/arquivos"
	"aulahub/api/internal/auth"
	"aulahub/api/internal/config"
	"aulahub/api/internal/servico"
	"aulahub/api/internal/store"
)

type ambiente struct {
	t       *testing.T
	srv     *httptest.Server
	dataDir string
	svc     *servico.Servico
}

func novoAmbiente(t *testing.T) *ambiente {
	t.Helper()
	dir := t.TempDir()
	st, err := store.Abrir(filepath.Join(dir, "aulahub.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Fechar() })
	disco, err := arquivos.NovoDisco(dir)
	if err != nil {
		t.Fatal(err)
	}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	svc := servico.Novo(st, disco, auth.NovoEmissor([]byte("segredo-de-teste")), log)
	if _, err := svc.SemearPrincipal(context.Background()); err != nil {
		t.Fatal(err)
	}
	cfg := config.Config{DataDir: dir, MaxUploadBytes: 1 << 30}
	srv := httptest.NewServer(Novo(svc, disco, cfg, log))
	t.Cleanup(srv.Close)
	return &ambiente{t: t, srv: srv, dataDir: dir, svc: svc}
}

type resposta struct {
	status int
	header http.Header
	corpo  []byte
}

func (r resposta) json(t *testing.T, v any) {
	t.Helper()
	if err := json.Unmarshal(r.corpo, v); err != nil {
		t.Fatalf("json inválido (%d): %v: %s", r.status, err, r.corpo)
	}
}

func (r resposta) problema(t *testing.T) Problema {
	t.Helper()
	var p Problema
	r.json(t, &p)
	return p
}

func (a *ambiente) req(metodo, caminho, token string, corpo io.Reader, tipo string, extra ...string) resposta {
	a.t.Helper()
	req, err := http.NewRequest(metodo, a.srv.URL+"/api/v1"+caminho, corpo)
	if err != nil {
		a.t.Fatal(err)
	}
	if tipo != "" {
		req.Header.Set("Content-Type", tipo)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(extra); i += 2 {
		req.Header.Set(extra[i], extra[i+1])
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		a.t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return resposta{status: res.StatusCode, header: res.Header, corpo: b}
}

func (a *ambiente) js(metodo, caminho, token string, v any, extra ...string) resposta {
	a.t.Helper()
	var corpo io.Reader
	tipo := ""
	if v != nil {
		b, _ := json.Marshal(v)
		corpo, tipo = bytes.NewReader(b), "application/json"
	}
	return a.req(metodo, caminho, token, corpo, tipo, extra...)
}

type parte struct {
	nome  string
	dados []byte
}

func (a *ambiente) multipart(caminho, token string, campos map[string]string, arqs ...parte) resposta {
	a.t.Helper()
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for k, v := range campos {
		w.WriteField(k, v)
	}
	for _, p := range arqs {
		f, _ := w.CreateFormFile("arquivos", p.nome)
		f.Write(p.dados)
	}
	w.Close()
	return a.req("POST", caminho, token, &buf, w.FormDataContentType())
}

func esperar(t *testing.T, r resposta, status int) {
	t.Helper()
	if r.status != status {
		t.Fatalf("status %d, esperado %d: %s", r.status, status, r.corpo)
	}
}

func esperarProblema(t *testing.T, r resposta, status int, code string) Problema {
	t.Helper()
	esperar(t, r, status)
	if ct := r.header.Get("Content-Type"); !strings.HasPrefix(ct, "application/problem+json") {
		t.Fatalf("Content-Type %q", ct)
	}
	p := r.problema(t)
	if p.Code != code || p.Status != status || p.Detail == "" {
		t.Fatalf("problema inesperado: %+v", p)
	}
	return p
}

func (a *ambiente) login(email string) string {
	a.t.Helper()
	r := a.js("POST", "/auth/login", "", map[string]string{"email": email, "senha": "aulahub123"})
	esperar(a.t, r, 200)
	var s servico.Sessao
	r.json(a.t, &s)
	return s.Token
}

func (a *ambiente) turmas(token string) []servico.Turma {
	a.t.Helper()
	r := a.js("GET", "/turmas", token, nil)
	esperar(a.t, r, 200)
	var ts []servico.Turma
	r.json(a.t, &ts)
	return ts
}

func turmaPorNome(t *testing.T, ts []servico.Turma, nome string) servico.Turma {
	t.Helper()
	for _, x := range ts {
		if x.Nome == nome {
			return x
		}
	}
	t.Fatalf("turma %q não encontrada", nome)
	return servico.Turma{}
}

func (a *ambiente) materias(token, turmaID string) []servico.Materia {
	a.t.Helper()
	r := a.js("GET", "/turmas/"+turmaID+"/materias", token, nil)
	esperar(a.t, r, 200)
	var ms []servico.Materia
	r.json(a.t, &ms)
	return ms
}

func materiaPorNome(t *testing.T, ms []servico.Materia, nome string) servico.Materia {
	t.Helper()
	for _, x := range ms {
		if x.Nome == nome {
			return x
		}
	}
	t.Fatalf("matéria %q não encontrada", nome)
	return servico.Materia{}
}

// materiaDoSeed devolve a matéria (do seed) da turma com os nomes dados.
func (a *ambiente) materiaDoSeed(token, turma, materia string) servico.Materia {
	a.t.Helper()
	return materiaPorNome(a.t, a.materias(token, turmaPorNome(a.t, a.turmas(token), turma).ID), materia)
}

func (a *ambiente) aulas(token, materiaID string) []servico.Aula {
	a.t.Helper()
	r := a.js("GET", "/materias/"+materiaID+"/aulas", token, nil)
	esperar(a.t, r, 200)
	var as []servico.Aula
	r.json(a.t, &as)
	return as
}

func (a *ambiente) materiais(token, materiaID, query string) []servico.Material {
	a.t.Helper()
	r := a.js("GET", "/materias/"+materiaID+"/materiais"+query, token, nil)
	esperar(a.t, r, 200)
	var ms []servico.Material
	r.json(a.t, &ms)
	return ms
}

var pdfMinimo = []byte("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF")

// contarBlobs conta os anexos guardados no banco (anexo_blobs) de um espaço;
// anexoID != "" restringe a um anexo.
func (a *ambiente) contarBlobs(espaco, anexoID string) int {
	a.t.Helper()
	db, err := sql.Open("sqlite", "file:"+filepath.Join(a.dataDir, "aulahub.db")+"?mode=ro")
	if err != nil {
		a.t.Fatal(err)
	}
	defer db.Close()
	q, args := `SELECT COUNT(*) FROM anexo_blobs WHERE espaco = ?`, []any{espaco}
	if anexoID != "" {
		q += ` AND anexo_id = ?`
		args = append(args, anexoID)
	}
	var n int
	if err := db.QueryRow(q, args...).Scan(&n); err != nil {
		a.t.Fatal(err)
	}
	return n
}

// arquivosNoDisco conta os arquivos de um espaço no disco ("" = principal).
func (a *ambiente) arquivosNoDisco(espaco string) int {
	if espaco == "" {
		espaco = "_principal"
	}
	ents, _ := os.ReadDir(filepath.Join(a.dataDir, "arquivos", espaco))
	return len(ents)
}

// ---------- testes ----------

func TestHealthECorrelationId(t *testing.T) {
	a := novoAmbiente(t)
	r := a.req("GET", "/health", "", nil, "", "X-Correlation-Id", "abc-123")
	esperar(t, r, 200)
	if r.header.Get("X-Correlation-Id") != "abc-123" {
		t.Fatalf("correlation id não reaproveitado: %q", r.header.Get("X-Correlation-Id"))
	}
	if r2 := a.req("GET", "/health", "", nil, ""); r2.header.Get("X-Correlation-Id") == "" {
		t.Fatal("correlation id ausente")
	}
}

func TestCadastroELogin(t *testing.T) {
	a := novoAmbiente(t)
	r := a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Nova Pessoa", "email": " Nova@Exemplo.com ", "senha": "segredo1", "papel": "ALUNO"})
	esperar(t, r, 201)
	var s servico.Sessao
	r.json(t, &s)
	if s.Token == "" || s.Usuario.Email != "nova@exemplo.com" || s.Usuario.Papel != "ALUNO" || s.Demo != nil {
		t.Fatalf("sessão inesperada: %+v", s)
	}
	p := esperarProblema(t, a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Outra", "email": "nova@exemplo.com", "senha": "segredo1", "papel": "ALUNO"}), 409, "CONFLITO")
	if p.Detail != "Já existe uma conta com este email." {
		t.Fatal(p.Detail)
	}
	p = esperarProblema(t, a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Ok Nome", "email": "x@y.z", "senha": "123", "papel": "ALUNO"}), 422, "VALIDACAO")
	if len(p.Errors) != 1 || p.Errors[0].Field != "senha" {
		t.Fatalf("%+v", p)
	}

	r = a.js("POST", "/auth/login", "", map[string]string{"email": "nova@exemplo.com", "senha": "segredo1"})
	esperar(t, r, 200)
	esperarProblema(t, a.js("POST", "/auth/login", "", map[string]string{"email": "nova@exemplo.com", "senha": "errada"}), 401, "CREDENCIAIS_INVALIDAS")
	esperarProblema(t, a.js("POST", "/auth/login", "", map[string]string{"email": "naoexiste@x.com", "senha": "errada"}), 401, "CREDENCIAIS_INVALIDAS")

	r = a.js("GET", "/auth/sessao", s.Token, nil)
	esperar(t, r, 200)
	esperarProblema(t, a.js("GET", "/auth/sessao", "", nil), 401, "NAO_AUTENTICADO")
	esperarProblema(t, a.js("GET", "/auth/sessao", s.Token+"x", nil), 401, "NAO_AUTENTICADO")
}

func TestSeedEVisibilidade(t *testing.T) {
	a := novoAmbiente(t)
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")

	tp := a.turmas(prof)
	if len(tp) != 2 || tp[0].Nome != "ADS-3A Noturno" || tp[1].Nome != "SI-4A Noturno" {
		t.Fatalf("turmas fora de ordem: %+v", tp)
	}
	bd := turmaPorNome(t, tp, "ADS-3A Noturno")
	if bd.CodigoConvite == "" || bd.TotalMaterias != 2 || bd.TotalMateriais != 9 || bd.TotalAlunos != 4 {
		t.Fatalf("turma do professor: %+v", bd)
	}
	bdAluno := turmaPorNome(t, a.turmas(aluno), "ADS-3A Noturno")
	if bdAluno.CodigoConvite != "" || bdAluno.TotalMaterias != 2 || bdAluno.TotalMateriais != 7 {
		t.Fatalf("turma do aluno: %+v", bdAluno)
	}
	if strings.Contains(string(a.js("GET", "/turmas", prof, nil).corpo), "disciplina") {
		t.Fatal("turma ainda expõe disciplina")
	}

	// matérias por nome, com totais visíveis para quem pede
	ms := a.materias(aluno, bd.ID)
	if len(ms) != 2 || ms[0].Nome != "Banco de Dados II" || ms[1].Nome != "Engenharia de Software" {
		t.Fatalf("matérias: %+v", ms)
	}
	if ms[0].TotalAulas != 4 || ms[0].TotalMateriais != 5 || ms[0].TurmaID != bd.ID || ms[0].Descricao == "" {
		t.Fatalf("matéria do aluno: %+v", ms[0])
	}
	bdm := materiaPorNome(t, a.materias(prof, bd.ID), "Banco de Dados II")
	if bdm.TotalMateriais != 6 {
		t.Fatalf("matéria do professor: %+v", bdm)
	}
	var detM servico.Materia
	r0 := a.js("GET", "/materias/"+bdm.ID, aluno, nil)
	esperar(t, r0, 200)
	r0.json(t, &detM)
	if detM.Turma == nil || detM.Turma.Nome != "ADS-3A Noturno" || detM.Turma.Periodo != "2026.2" || detM.TotalMateriais != 5 {
		t.Fatalf("detalhe da matéria: %s", r0.corpo)
	}
	var det servico.Turma
	r := a.js("GET", "/turmas/"+bd.ID, aluno, nil)
	esperar(t, r, 200)
	if strings.Contains(string(r.corpo), "alunos") || strings.Contains(string(r.corpo), "codigoConvite") {
		t.Fatalf("aluno recebeu dados de professor: %s", r.corpo)
	}
	r = a.js("GET", "/turmas/"+bd.ID, prof, nil)
	r.json(t, &det)
	if det.Alunos == nil || len(*det.Alunos) != 4 {
		t.Fatalf("detalhe do professor sem alunos: %s", r.corpo)
	}

	// aluno não vê rascunho na lista e recebe 404 ao abrir por id
	var rascunho servico.Material
	for _, m := range a.materiais(prof, bdm.ID, "?status=RASCUNHO") {
		rascunho = m
	}
	if rascunho.ID == "" {
		t.Fatal("seed sem rascunho")
	}
	for _, m := range a.materiais(aluno, bdm.ID, "") {
		if m.Status != "PUBLICADO" {
			t.Fatalf("aluno viu %s", m.Status)
		}
	}
	esperarProblema(t, a.js("GET", "/materiais/"+rascunho.ID, aluno, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.req("GET", "/anexos/"+rascunho.Anexos[0].ID+"/download", aluno, nil, ""), 404, "NAO_ENCONTRADO")

	// busca sem acento/caixa, inclusive em nome de anexo
	if ms := a.materiais(aluno, bdm.ID, "?q=DOCUMENTACAO"); len(ms) != 1 {
		t.Fatalf("busca por título: %d", len(ms))
	}
	if ms := a.materiais(aluno, bdm.ID, "?q=resumo-p1"); len(ms) != 1 {
		t.Fatalf("busca por anexo: %d", len(ms))
	}

	// download do seed
	pub := a.materiais(aluno, bdm.ID, "?tipo=RESUMO_PROVA")[0]
	r = a.req("GET", "/anexos/"+pub.Anexos[0].ID+"/download", aluno, nil, "")
	esperar(t, r, 200)
	if !bytes.HasPrefix(r.corpo, []byte("%PDF-1.4")) || r.header.Get("Content-Type") != "application/pdf" ||
		!strings.Contains(r.header.Get("Content-Disposition"), "filename*=UTF-8''resumo-p1.pdf") {
		t.Fatalf("download inesperado: %v", r.header)
	}

	// aulas ordenadas, com totais visíveis
	aulas := a.aulas(aluno, bdm.ID)
	if len(aulas) != 4 || aulas[0].Numero != 1 || aulas[3].TotalMateriais != 0 || aulas[0].MateriaID != bdm.ID || aulas[0].TotalMateriais != 1 {
		t.Fatalf("aulas: %+v", aulas)
	}
}

func TestProfessorNaoAcessaTurmaAlheia(t *testing.T) {
	a := novoAmbiente(t)
	r := a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Outro Professor", "email": "outro@x.com", "senha": "segredo1", "papel": "PROFESSOR"})
	esperar(t, r, 201)
	var s servico.Sessao
	r.json(t, &s)
	if len(a.turmas(s.Token)) != 0 {
		t.Fatal("professor novo vê turmas alheias")
	}
	prof := a.login("prof@aulahub.dev")
	bd := turmaPorNome(t, a.turmas(prof), "ADS-3A Noturno")
	bdm := materiaPorNome(t, a.materias(prof, bd.ID), "Banco de Dados II")
	p := esperarProblema(t, a.js("GET", "/turmas/"+bd.ID, s.Token, nil), 404, "NAO_ENCONTRADO")
	if p.Detail != "Turma não encontrada." {
		t.Fatal(p.Detail)
	}
	esperarProblema(t, a.js("GET", "/turmas/"+bd.ID+"/materias", s.Token, nil), 404, "NAO_ENCONTRADO")
	p = esperarProblema(t, a.js("GET", "/materias/"+bdm.ID, s.Token, nil), 404, "NAO_ENCONTRADO")
	if p.Detail != "Matéria não encontrada." {
		t.Fatal(p.Detail)
	}
	esperarProblema(t, a.js("GET", "/materias/"+bdm.ID+"/materiais", s.Token, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/materias/"+bdm.ID+"/aulas", s.Token, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("PUT", "/turmas/"+bd.ID, s.Token, map[string]string{"nome": "X1", "periodo": "2026.1"}), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.multipart("/materias/"+bdm.ID+"/materiais", s.Token, map[string]string{"tipo": "OUTRO", "titulo": "Invasão"}), 404, "NAO_ENCONTRADO")
	// as rotas antigas por turma não existem mais
	if r := a.js("GET", "/turmas/"+bd.ID+"/materiais", prof, nil); r.status == 200 {
		t.Fatal("GET /turmas/{id}/materiais ainda responde")
	}
	if r := a.js("GET", "/turmas/"+bd.ID+"/aulas", prof, nil); r.status == 200 {
		t.Fatal("GET /turmas/{id}/aulas ainda responde")
	}
}

func TestAlunoTentandoAcaoDeProfessor(t *testing.T) {
	a := novoAmbiente(t)
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")
	bd := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	var arquivado servico.Material
	for _, m := range a.materiais(prof, a.materiaDoSeed(prof, "ADS-3A Noturno", "Engenharia de Software").ID, "?status=ARQUIVADO") {
		arquivado = m
	}
	pub := a.materiais(aluno, bd.ID, "")[0]
	esperarProblema(t, a.js("POST", "/materiais/"+pub.ID+"/arquivar", aluno, nil), 403, "SEM_PERMISSAO")
	esperarProblema(t, a.js("DELETE", "/materiais/"+pub.ID, aluno, nil), 403, "SEM_PERMISSAO")
	// material arquivado é invisível ao aluno → 404 antes do 403
	esperarProblema(t, a.js("POST", "/materiais/"+arquivado.ID+"/publicar", aluno, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", aluno, map[string]string{"tipo": "OUTRO", "titulo": "Do aluno", "acao": "PUBLICAR"}, parte{"a.pdf", pdfMinimo}), 403, "SEM_PERMISSAO")
	esperarProblema(t, a.js("POST", "/turmas", aluno, map[string]string{"nome": "Nova", "periodo": "2026.2"}), 403, "SEM_PERMISSAO")
	esperarProblema(t, a.js("POST", "/materias/"+bd.ID+"/aulas", aluno, map[string]any{"dataAula": "2026-01-01", "numero": 9, "titulo": "Aula"}), 403, "SEM_PERMISSAO")
}

func TestTurmaCodigoEAulas(t *testing.T) {
	a := novoAmbiente(t)
	prof := a.login("prof@aulahub.dev")
	r := a.js("POST", "/turmas", prof, map[string]string{"nome": "Nova Turma", "periodo": "2026.3"})
	p := esperarProblema(t, r, 422, "VALIDACAO")
	if p.Errors[0].Field != "periodo" {
		t.Fatalf("%+v", p)
	}
	r = a.js("POST", "/turmas", prof, map[string]string{"nome": "Nova Turma", "periodo": "2026.2"})
	esperar(t, r, 201)
	var turma servico.Turma
	r.json(t, &turma)
	if len(turma.CodigoConvite) != 6 || strings.ContainsAny(turma.CodigoConvite, "IO01") || turma.TotalMaterias != 0 {
		t.Fatalf("turma: %+v", turma)
	}
	r = a.js("PUT", "/turmas/"+turma.ID, prof, map[string]string{"nome": "Turma Renomeada", "periodo": "2026.1"})
	esperar(t, r, 200)
	r.json(t, &turma)
	if turma.Nome != "Turma Renomeada" || turma.Periodo != "2026.1" {
		t.Fatalf("turma atualizada: %+v", turma)
	}
	var redes, so servico.Materia
	r = a.js("POST", "/turmas/"+turma.ID+"/materias", prof, map[string]string{"nome": "Redes"})
	esperar(t, r, 201)
	r.json(t, &redes)
	a.js("POST", "/turmas/"+turma.ID+"/materias", prof, map[string]string{"nome": "Sistemas Operacionais"}).json(t, &so)

	r = a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Aluno Novo", "email": "an@x.com", "senha": "segredo1", "papel": "ALUNO"})
	var s servico.Sessao
	r.json(t, &s)
	esperarProblema(t, a.js("POST", "/turmas/entrar", s.Token, map[string]string{"codigo": "ZZZZZZ"}), 404, "NAO_ENCONTRADO")
	esperar(t, a.js("POST", "/turmas/entrar", s.Token, map[string]string{"codigo": " " + strings.ToLower(turma.CodigoConvite)}), 200)
	esperarProblema(t, a.js("POST", "/turmas/entrar", prof, map[string]string{"codigo": turma.CodigoConvite}), 403, "SEM_PERMISSAO")

	r = a.js("POST", "/materias/"+redes.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-01", "numero": 1, "titulo": "Primeira"})
	esperar(t, r, 201)
	var aula servico.Aula
	r.json(t, &aula)
	if aula.MateriaID != redes.ID || aula.TurmaID != turma.ID {
		t.Fatalf("aula: %+v", aula)
	}
	p = esperarProblema(t, a.js("POST", "/materias/"+redes.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-08", "numero": 1, "titulo": "Repetida"}), 409, "CONFLITO")
	if p.Detail != "Já existe a aula 1 nesta matéria." {
		t.Fatal(p.Detail)
	}
	esperarProblema(t, a.js("POST", "/materias/"+redes.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-08", "numero": 1.5, "titulo": "Fração"}), 422, "VALIDACAO")
	// o número é único por matéria: a aula 1 de outra matéria da mesma turma é aceita
	esperar(t, a.js("POST", "/materias/"+so.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-02", "numero": 1, "titulo": "Primeira de SO"}), 201)
	// e mudar o número para um já usado na própria matéria dá 409
	r = a.js("POST", "/materias/"+redes.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-09", "numero": 2, "titulo": "Segunda"})
	esperar(t, r, 201)
	var segunda servico.Aula
	r.json(t, &segunda)
	esperarProblema(t, a.js("PUT", "/aulas/"+segunda.ID, prof, map[string]any{"dataAula": "2026-03-09", "numero": 1, "titulo": "Segunda"}), 409, "CONFLITO")
	if as := a.aulas(prof, so.ID); len(as) != 1 || as[0].Titulo != "Primeira de SO" {
		t.Fatalf("aulas de SO: %+v", as)
	}
	if ts := a.turmas(prof); turmaPorNome(t, ts, "Turma Renomeada").TotalMaterias != 2 {
		t.Fatal("totalMaterias não conta as matérias")
	}
}

func TestUploadsInvalidos(t *testing.T) {
	a := novoAmbiente(t)
	prof := a.login("prof@aulahub.dev")
	bd := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	campos := map[string]string{"tipo": "SLIDE", "titulo": "Slides novos"}
	exe := append([]byte("MZ\x90\x00"), make([]byte, 64)...)

	p := esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, parte{"virus.exe", exe}), 422, "VALIDACAO")
	if p.Detail != "Arquivos .exe não são aceitos." || p.Errors[0].Field != "arquivos" {
		t.Fatalf("%+v", p)
	}
	p = esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, parte{"slides.pdf", exe}), 422, "VALIDACAO")
	if !strings.Contains(p.Detail, "não corresponde") {
		t.Fatal(p.Detail)
	}
	esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, parte{"foto.png", []byte("não é png de verdade")}), 422, "VALIDACAO")
	esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, parte{"vazio.pdf", nil}), 422, "VALIDACAO")
	esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, parte{"semextensao", pdfMinimo}), 422, "VALIDACAO")
	var muitos []parte
	for i := 0; i < 11; i++ {
		muitos = append(muitos, parte{fmt.Sprintf("a%d.pdf", i), pdfMinimo})
	}
	p = esperarProblema(t, a.multipart("/materias/"+bd.ID+"/materiais", prof, campos, muitos...), 422, "VALIDACAO")
	if p.Detail != "Envie no máximo 10 arquivos por vez." {
		t.Fatal(p.Detail)
	}
	// nada sobrou no temporário nem no disco do espaço além do seed
	if ents, _ := os.ReadDir(filepath.Join(a.dataDir, "tmp")); len(ents) != 0 {
		t.Fatalf("temporários sobrando: %d", len(ents))
	}
	if n := a.contarBlobs("", ""); n != 11 {
		t.Fatalf("anexos no banco: %d (seed tem 11)", n)
	}
	if n := a.arquivosNoDisco(""); n != 0 {
		t.Fatalf("arquivos no disco: %d", n)
	}
}

func TestCicloDoMaterial(t *testing.T) {
	a := novoAmbiente(t)
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")
	bd := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	base := "/materias/" + bd.ID + "/materiais"

	// publicar sem anexo nem link → 422
	p := esperarProblema(t, a.multipart(base, prof, map[string]string{"tipo": "RESUMO_PROVA", "titulo": "Resumo P2", "acao": "PUBLICAR"}), 422, "VALIDACAO")
	if p.Detail != "Para publicar, adicione pelo menos um arquivo ou um link." {
		t.Fatal(p.Detail)
	}
	esperarProblema(t, a.multipart(base, prof, map[string]string{"tipo": "LINK", "titulo": "Link inseguro", "linkExterno": "http://x.com"}), 422, "VALIDACAO")

	r := a.multipart(base, prof, map[string]string{"tipo": "RESUMO_PROVA", "titulo": "Resumo P2", "descricao": "Matéria da P2"})
	esperar(t, r, 201)
	var m servico.Material
	r.json(t, &m)
	if m.Status != "RASCUNHO" || len(m.Anexos) != 0 || m.Autor.Nome != "Prof. Carlos Lima" {
		t.Fatalf("%+v", m)
	}
	esperarProblema(t, a.js("POST", "/materiais/"+m.ID+"/publicar", prof, nil), 422, "VALIDACAO")
	esperarProblema(t, a.js("POST", "/materiais/"+m.ID+"/arquivar", prof, nil), 409, "CONFLITO")

	// anexa e publica
	r = a.multipart("/materiais/"+m.ID+"/anexos", prof, nil, parte{"Resumo Ação.pdf", pdfMinimo})
	esperar(t, r, 200)
	r.json(t, &m)
	if len(m.Anexos) != 1 || m.Anexos[0].MimeType != "application/pdf" || m.Anexos[0].TamanhoBytes != int64(len(pdfMinimo)) {
		t.Fatalf("%+v", m.Anexos)
	}
	r = a.js("POST", "/materiais/"+m.ID+"/publicar", prof, nil)
	esperar(t, r, 200)
	r.json(t, &m)
	if m.Status != "PUBLICADO" || m.PublicadoEm == "" {
		t.Fatalf("%+v", m)
	}
	esperarProblema(t, a.js("POST", "/materiais/"+m.ID+"/publicar", prof, nil), 409, "CONFLITO")
	if ms := a.materiais(aluno, bd.ID, ""); ms[0].ID != m.ID {
		t.Fatal("publicado mais recente deveria vir primeiro")
	}
	r = a.req("GET", "/anexos/"+m.Anexos[0].ID+"/download", aluno, nil, "")
	esperar(t, r, 200)
	if !bytes.Equal(r.corpo, pdfMinimo) || !strings.Contains(r.header.Get("Content-Disposition"), "filename*=UTF-8''Resumo%20A%C3%A7%C3%A3o.pdf") {
		t.Fatalf("download: %v", r.header)
	}
	// não pode tirar o único anexo de publicado sem link, nem excluir publicado
	esperarProblema(t, a.js("DELETE", "/materiais/"+m.ID+"/anexos/"+m.Anexos[0].ID, prof, nil), 422, "VALIDACAO")
	esperarProblema(t, a.js("DELETE", "/materiais/"+m.ID, prof, nil), 409, "CONFLITO")

	// arquivar → aluno deixa de ver; republicar → volta
	esperar(t, a.js("POST", "/materiais/"+m.ID+"/arquivar", prof, nil), 200)
	esperarProblema(t, a.js("GET", "/materiais/"+m.ID, aluno, nil), 404, "NAO_ENCONTRADO")
	esperar(t, a.js("POST", "/materiais/"+m.ID+"/publicar", prof, nil), 200)
	esperar(t, a.js("GET", "/materiais/"+m.ID, aluno, nil), 200)

	// arquivar e excluir: some do banco e do disco
	esperar(t, a.js("POST", "/materiais/"+m.ID+"/arquivar", prof, nil), 200)
	if a.contarBlobs("", m.Anexos[0].ID) != 1 {
		t.Fatal("arquivo pequeno deveria estar no banco antes da exclusão")
	}
	esperar(t, a.js("DELETE", "/materiais/"+m.ID, prof, nil), 204)
	esperarProblema(t, a.js("GET", "/materiais/"+m.ID, prof, nil), 404, "NAO_ENCONTRADO")
	if a.contarBlobs("", m.Anexos[0].ID) != 0 {
		t.Fatal("conteúdo do anexo não foi apagado do banco")
	}
}

func TestExcluirAula(t *testing.T) {
	a := novoAmbiente(t)
	prof := a.login("prof@aulahub.dev")
	bd := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	aulas := a.aulas(prof, bd.ID)

	p := esperarProblema(t, a.js("DELETE", "/aulas/"+aulas[0].ID, prof, nil), 409, "CONFLITO")
	if p.Detail != "Esta aula tem materiais publicados. Arquive-os antes de excluir a aula." {
		t.Fatal(p.Detail)
	}
	// aula 4 só tem rascunho: exclui e o rascunho fica sem aula
	esperar(t, a.js("DELETE", "/aulas/"+aulas[3].ID, prof, nil), 204)
	for _, m := range a.materiais(prof, bd.ID, "?status=RASCUNHO") {
		if m.AulaID != "" {
			t.Fatalf("rascunho continua ligado à aula: %+v", m)
		}
	}
	esperarProblema(t, a.js("DELETE", "/aulas/"+aulas[3].ID, prof, nil), 404, "NAO_ENCONTRADO")
}

func criarSala(t *testing.T, a *ambiente) servico.SalaCriada {
	t.Helper()
	r := a.js("POST", "/salas", "", nil)
	esperar(t, r, 201)
	var s servico.SalaCriada
	r.json(t, &s)
	if len(s.Token) != 22 || s.ChaveApresentador == "" || s.Encerrada {
		t.Fatalf("sala: %+v", s)
	}
	return s
}

func TestSalaDeApresentacao(t *testing.T) {
	a := novoAmbiente(t)
	sala := criarSala(t, a)

	r := a.js("GET", "/salas/"+sala.Token, "", nil)
	esperar(t, r, 200)
	if strings.Contains(string(r.corpo), "chave") {
		t.Fatal("GET da sala não pode expor a chave")
	}
	esperarProblema(t, a.js("GET", "/salas/inexistente", "", nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("POST", "/salas/inexistente/entrar", "", map[string]string{"papel": "ALUNO"}), 404, "NAO_ENCONTRADO")

	// entrar como aluno
	r = a.js("POST", "/salas/"+sala.Token+"/entrar", "", map[string]string{"papel": "ALUNO"})
	esperar(t, r, 200)
	var sa servico.Sessao
	r.json(t, &sa)
	if sa.Usuario.Nome != "Aluno Visitante" || sa.Demo == nil || sa.Demo.SalaToken != sala.Token {
		t.Fatalf("%+v", sa)
	}
	var info servico.SalaApresentacao
	a.js("GET", "/salas/"+sala.Token, "", nil).json(t, &info)
	if info.Entradas != 1 {
		t.Fatalf("entradas: %d", info.Entradas)
	}
	var ses servico.Sessao
	a.js("GET", "/auth/sessao", sa.Token, nil).json(t, &ses)
	if ses.Demo == nil || ses.Demo.ExpiraEm != sala.ExpiraEm {
		t.Fatalf("sessão demo: %+v", ses)
	}

	// trocar papel
	r = a.js("POST", "/auth/trocar-papel", sa.Token, map[string]string{"papel": "PROFESSOR"})
	esperar(t, r, 200)
	var sp servico.Sessao
	r.json(t, &sp)
	if sp.Usuario.Nome != "Professor Visitante" || sp.Usuario.Papel != "PROFESSOR" || sp.Demo == nil {
		t.Fatalf("%+v", sp)
	}
	principal := a.login("prof@aulahub.dev")
	esperarProblema(t, a.js("POST", "/auth/trocar-papel", principal, map[string]string{"papel": "ALUNO"}), 401, "NAO_AUTENTICADO")

	// isolamento nos dois sentidos
	turmasSala := a.turmas(sp.Token)
	turmasPrincipal := a.turmas(principal)
	if len(turmasSala) != 2 {
		t.Fatalf("seed da sala: %d turmas", len(turmasSala))
	}
	for _, ts := range turmasSala {
		for _, tp := range turmasPrincipal {
			if ts.ID == tp.ID {
				t.Fatal("sala e principal compartilham turma")
			}
		}
	}
	bdPrincipal := turmaPorNome(t, turmasPrincipal, "ADS-3A Noturno")
	bdSala := turmaPorNome(t, turmasSala, "ADS-3A Noturno")
	esperarProblema(t, a.js("GET", "/turmas/"+bdPrincipal.ID, sp.Token, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/turmas/"+bdSala.ID, principal, nil), 404, "NAO_ENCONTRADO")
	bdmPrincipal := materiaPorNome(t, a.materias(principal, bdPrincipal.ID), "Banco de Dados II")
	bdmSala := materiaPorNome(t, a.materias(sp.Token, bdSala.ID), "Banco de Dados II")
	esperarProblema(t, a.js("GET", "/materias/"+bdmPrincipal.ID, sp.Token, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/materias/"+bdmSala.ID, principal, nil), 404, "NAO_ENCONTRADO")
	anexoPrincipal := a.materiais(principal, bdmPrincipal.ID, "?tipo=RESUMO_PROVA")[0].Anexos[0].ID
	esperarProblema(t, a.req("GET", "/anexos/"+anexoPrincipal+"/download", sp.Token, nil, ""), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("POST", "/turmas/entrar", sa.Token, map[string]string{"codigo": bdPrincipal.CodigoConvite}), 404, "NAO_ENCONTRADO")
	// visitante não tem senha: login no principal não funciona
	esperarProblema(t, a.js("POST", "/auth/login", "", map[string]string{"email": "aluno.visitante@sala.aulahub", "senha": ""}), 401, "CREDENCIAIS_INVALIDAS")

	// upload na sala: pequeno vai para o banco, grande para o diretório da sala
	a.svc.LimiteBlob = 1024
	r = a.multipart("/materias/"+bdmSala.ID+"/materiais", sp.Token, map[string]string{"tipo": "OUTRO", "titulo": "Da sala", "acao": "PUBLICAR"},
		parte{"sala.pdf", pdfMinimo}, parte{"grande.pdf", pdfGrande(4096)})
	esperar(t, r, 201)
	dirSala := filepath.Join(a.dataDir, "arquivos", sala.Token)
	if n := a.contarBlobs(sala.Token, ""); n != 12 {
		t.Fatalf("anexos da sala no banco: %d", n)
	}
	if n := a.arquivosNoDisco(sala.Token); n != 1 {
		t.Fatalf("arquivos da sala no disco: %d", n)
	}

	// encerrar
	esperarProblema(t, a.js("POST", "/salas/"+sala.Token+"/encerrar", "", nil, "X-Chave-Apresentador", "errada"), 403, "SEM_PERMISSAO")
	esperarProblema(t, a.js("POST", "/salas/"+sala.Token+"/encerrar", "", nil), 403, "SEM_PERMISSAO")
	esperar(t, a.js("GET", "/turmas", sp.Token, nil), 200)
	esperar(t, a.js("POST", "/salas/"+sala.Token+"/encerrar", "", nil, "X-Chave-Apresentador", sala.ChaveApresentador), 204)

	esperarProblema(t, a.js("GET", "/turmas", sp.Token, nil), 401, "NAO_AUTENTICADO")
	esperarProblema(t, a.js("GET", "/auth/sessao", sa.Token, nil), 401, "NAO_AUTENTICADO")
	esperarProblema(t, a.js("POST", "/salas/"+sala.Token+"/entrar", "", map[string]string{"papel": "ALUNO"}), 404, "NAO_ENCONTRADO")
	a.js("GET", "/salas/"+sala.Token, "", nil).json(t, &info)
	if !info.Encerrada {
		t.Fatal("sala deveria constar como encerrada")
	}
	if _, err := os.Stat(dirSala); !os.IsNotExist(err) {
		t.Fatal("arquivos da sala continuam no disco")
	}
	if n := a.contarBlobs(sala.Token, ""); n != 0 {
		t.Fatalf("anexos da sala continuam no banco: %d", n)
	}
	// principal intacto
	if len(a.turmas(principal)) != 2 {
		t.Fatal("encerrar a sala afetou o principal")
	}
}

func TestLimiteDeCriacaoDeSalas(t *testing.T) {
	a := novoAmbiente(t)
	for i := 0; i < LimiteSalasPorHora; i++ {
		esperar(t, a.js("POST", "/salas", "", nil), 201)
	}
	r := a.js("POST", "/salas", "", nil)
	esperarProblema(t, r, 429, "LIMITE")
	if r.header.Get("Retry-After") == "" {
		t.Fatal("Retry-After ausente")
	}
}

func TestSalaVencidaELimpa(t *testing.T) {
	a := novoAmbiente(t)
	sala := criarSala(t, a)
	var s servico.Sessao
	a.js("POST", "/salas/"+sala.Token+"/entrar", "", map[string]string{"papel": "PROFESSOR"}).json(t, &s)
	esperar(t, a.js("GET", "/turmas", s.Token, nil), 200)

	a.svc.Agora = func() time.Time { return time.Now().Add(servico.DuracaoSala + time.Minute) }
	var info servico.SalaApresentacao
	a.js("GET", "/salas/"+sala.Token, "", nil).json(t, &info)
	if !info.Encerrada {
		t.Fatal("sala vencida deveria constar como encerrada")
	}
	esperarProblema(t, a.js("GET", "/turmas", s.Token, nil), 401, "NAO_AUTENTICADO")
	if err := a.svc.LimparSalasVencidas(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(a.dataDir, "arquivos", sala.Token)); !os.IsNotExist(err) {
		t.Fatal("job não apagou os arquivos da sala vencida")
	}
	if n := a.contarBlobs(sala.Token, ""); n != 0 {
		t.Fatalf("job não apagou os anexos da sala no banco: %d", n)
	}
}

// pdfGrande gera um PDF válido (cabeçalho e fim) com n bytes.
func pdfGrande(n int) []byte {
	b := append([]byte{}, pdfMinimo[:len(pdfMinimo)-5]...)
	for len(b) < n-6 {
		b = append(b, '%', ' ', 'x', '\n')
	}
	return append(b, []byte("\n%%EOF")...)
}

func TestArmazenamentoHibrido(t *testing.T) {
	a := novoAmbiente(t)
	a.svc.LimiteBlob = 1024
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")
	bd := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	grande := pdfGrande(4096)

	r := a.multipart("/materias/"+bd.ID+"/materiais", prof, map[string]string{"tipo": "SLIDE", "titulo": "Híbrido", "acao": "PUBLICAR"},
		parte{"pequeno.pdf", pdfMinimo}, parte{"grande.pdf", grande})
	esperar(t, r, 201)
	var m servico.Material
	r.json(t, &m)
	if len(m.Anexos) != 2 {
		t.Fatalf("anexos: %d", len(m.Anexos))
	}
	peq, grd := m.Anexos[0], m.Anexos[1]

	// pequeno: no banco, fora do disco; grande: no disco, fora do banco
	if a.contarBlobs("", peq.ID) != 1 || a.contarBlobs("", grd.ID) != 0 {
		t.Fatal("pequeno deveria estar só no banco")
	}
	if _, err := os.Stat(filepath.Join(a.dataDir, "arquivos", "_principal", grd.ID)); err != nil {
		t.Fatal("grande deveria estar no disco")
	}
	if _, err := os.Stat(filepath.Join(a.dataDir, "arquivos", "_principal", peq.ID)); !os.IsNotExist(err) {
		t.Fatal("pequeno não deveria estar no disco")
	}
	if ents, _ := os.ReadDir(filepath.Join(a.dataDir, "tmp")); len(ents) != 0 {
		t.Fatalf("temporários sobrando: %d", len(ents))
	}

	// downloads idênticos, com MIME e Range nos dois armazenamentos
	for _, c := range []struct {
		id    string
		dados []byte
	}{{peq.ID, pdfMinimo}, {grd.ID, grande}} {
		r = a.req("GET", "/anexos/"+c.id+"/download", aluno, nil, "")
		esperar(t, r, 200)
		if !bytes.Equal(r.corpo, c.dados) || r.header.Get("Content-Type") != "application/pdf" {
			t.Fatalf("download %s: %d bytes, %s", c.id, len(r.corpo), r.header.Get("Content-Type"))
		}
		r = a.req("GET", "/anexos/"+c.id+"/download", aluno, nil, "", "Range", "bytes=0-7")
		if r.status != http.StatusPartialContent || string(r.corpo) != "%PDF-1.4" {
			t.Fatalf("range %s: %d %q", c.id, r.status, r.corpo)
		}
	}

	// remover o grande apaga do disco; excluir o material apaga o BLOB
	esperar(t, a.js("DELETE", "/materiais/"+m.ID+"/anexos/"+grd.ID, prof, nil), 200)
	if _, err := os.Stat(filepath.Join(a.dataDir, "arquivos", "_principal", grd.ID)); !os.IsNotExist(err) {
		t.Fatal("anexo grande removido continua no disco")
	}
	esperar(t, a.js("POST", "/materiais/"+m.ID+"/arquivar", prof, nil), 200)
	esperar(t, a.js("DELETE", "/materiais/"+m.ID, prof, nil), 204)
	if a.contarBlobs("", peq.ID) != 0 {
		t.Fatal("BLOB do material excluído continua no banco")
	}
}

func TestCrudDeMateria(t *testing.T) {
	a := novoAmbiente(t)
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")
	bd := turmaPorNome(t, a.turmas(prof), "ADS-3A Noturno")
	si := turmaPorNome(t, a.turmas(prof), "SI-4A Noturno")
	base := "/turmas/" + bd.ID + "/materias"

	// validações
	p := esperarProblema(t, a.js("POST", base, prof, map[string]string{"nome": " x "}), 422, "VALIDACAO")
	if p.Errors[0].Field != "nome" {
		t.Fatalf("%+v", p)
	}
	esperarProblema(t, a.js("POST", base, prof, map[string]string{"nome": strings.Repeat("a", 121)}), 422, "VALIDACAO")
	p = esperarProblema(t, a.js("POST", base, prof, map[string]string{"nome": "Redes", "descricao": strings.Repeat("d", 2001)}), 422, "VALIDACAO")
	if p.Errors[0].Field != "descricao" {
		t.Fatalf("%+v", p)
	}
	// nome único na turma sem diferenciar caixa
	p = esperarProblema(t, a.js("POST", base, prof, map[string]string{"nome": "  banco de dados ii "}), 409, "CONFLITO")
	if p.Detail != "Já existe uma matéria com este nome nesta turma." {
		t.Fatal(p.Detail)
	}
	// o mesmo nome em outra turma é aceito
	esperar(t, a.js("POST", "/turmas/"+si.ID+"/materias", prof, map[string]string{"nome": "Banco de Dados II"}), 201)

	// aluno da turma: 403; aluno de outra turma: 404
	esperarProblema(t, a.js("POST", base, aluno, map[string]string{"nome": "Do aluno"}), 403, "SEM_PERMISSAO")
	r := a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Aluno Alheio", "email": "alheio@x.com", "senha": "segredo1", "papel": "ALUNO"})
	esperar(t, r, 201)
	var alheio servico.Sessao
	r.json(t, &alheio)
	esperarProblema(t, a.js("POST", base, alheio.Token, map[string]string{"nome": "Invasão"}), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", base, alheio.Token, nil), 404, "NAO_ENCONTRADO")

	// criar
	r = a.js("POST", base, prof, map[string]string{"nome": " Algoritmos ", "descricao": " Estruturas de dados "})
	esperar(t, r, 201)
	var m servico.Materia
	r.json(t, &m)
	if m.Nome != "Algoritmos" || m.Descricao != "Estruturas de dados" || m.TurmaID != bd.ID || m.TotalAulas != 0 || m.TotalMateriais != 0 || m.CriadaEm == "" {
		t.Fatalf("%+v", m)
	}
	ms := a.materias(aluno, bd.ID)
	if len(ms) != 3 || ms[0].Nome != "Algoritmos" {
		t.Fatalf("aluno deveria ver a nova matéria primeiro (ordem por nome): %+v", ms)
	}
	esperarProblema(t, a.js("PUT", "/materias/"+m.ID, alheio.Token, map[string]string{"nome": "X"}), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/materias/"+m.ID, alheio.Token, nil), 404, "NAO_ENCONTRADO")

	// atualizar: o próprio nome (mudando a caixa) é aceito; o de outra matéria não
	esperarProblema(t, a.js("PUT", "/materias/"+m.ID, prof, map[string]string{"nome": "ENGENHARIA DE SOFTWARE"}), 409, "CONFLITO")
	esperarProblema(t, a.js("PUT", "/materias/"+m.ID, aluno, map[string]string{"nome": "Algoritmos I"}), 403, "SEM_PERMISSAO")
	r = a.js("PUT", "/materias/"+m.ID, prof, map[string]string{"nome": "ALGORITMOS"})
	esperar(t, r, 200)
	m = servico.Materia{}
	r.json(t, &m)
	if m.Nome != "ALGORITMOS" || m.Descricao != "" {
		t.Fatalf("%+v", m)
	}

	// excluir: aluno 403, professor 204, depois 404
	esperarProblema(t, a.js("DELETE", "/materias/"+m.ID, aluno, nil), 403, "SEM_PERMISSAO")
	esperar(t, a.js("DELETE", "/materias/"+m.ID, prof, nil), 204)
	esperarProblema(t, a.js("GET", "/materias/"+m.ID, prof, nil), 404, "NAO_ENCONTRADO")
	if len(a.materias(prof, bd.ID)) != 2 {
		t.Fatal("matéria excluída continua na lista")
	}
}

func TestExcluirMateria(t *testing.T) {
	a := novoAmbiente(t)
	a.svc.LimiteBlob = 1024
	prof := a.login("prof@aulahub.dev")
	bdm := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")

	p := esperarProblema(t, a.js("DELETE", "/materias/"+bdm.ID, prof, nil), 409, "CONFLITO")
	if p.Detail != "Esta matéria tem materiais publicados. Arquive-os antes de excluir a matéria." {
		t.Fatal(p.Detail)
	}

	// matéria nova com aula, rascunho com anexo no banco e no disco, e um arquivado
	bd := turmaPorNome(t, a.turmas(prof), "ADS-3A Noturno")
	var m servico.Materia
	a.js("POST", "/turmas/"+bd.ID+"/materias", prof, map[string]string{"nome": "Temporária"}).json(t, &m)
	var aula servico.Aula
	a.js("POST", "/materias/"+m.ID+"/aulas", prof, map[string]any{"dataAula": "2026-03-01", "numero": 1, "titulo": "Única"}).json(t, &aula)
	r := a.multipart("/materias/"+m.ID+"/materiais", prof, map[string]string{"tipo": "SLIDE", "titulo": "Rascunho", "aulaId": aula.ID},
		parte{"pequeno.pdf", pdfMinimo}, parte{"grande.pdf", pdfGrande(4096)})
	esperar(t, r, 201)
	var rasc servico.Material
	r.json(t, &rasc)
	if rasc.MateriaID != m.ID || rasc.TurmaID != bd.ID || rasc.AulaID != aula.ID {
		t.Fatalf("%+v", rasc)
	}
	r = a.multipart("/materias/"+m.ID+"/materiais", prof, map[string]string{"tipo": "LINK", "titulo": "Publicado", "linkExterno": "https://x.com", "acao": "PUBLICAR"})
	esperar(t, r, 201)
	var pub servico.Material
	r.json(t, &pub)
	esperarProblema(t, a.js("DELETE", "/materias/"+m.ID, prof, nil), 409, "CONFLITO")
	esperar(t, a.js("POST", "/materiais/"+pub.ID+"/arquivar", prof, nil), 200)

	peq, grd := rasc.Anexos[0], rasc.Anexos[1]
	arqGrande := filepath.Join(a.dataDir, "arquivos", "_principal", grd.ID)
	if a.contarBlobs("", peq.ID) != 1 {
		t.Fatal("pequeno deveria estar no banco")
	}
	if _, err := os.Stat(arqGrande); err != nil {
		t.Fatal("grande deveria estar no disco")
	}
	antes := bd.TotalMateriais

	esperar(t, a.js("DELETE", "/materias/"+m.ID, prof, nil), 204)
	esperarProblema(t, a.js("GET", "/materias/"+m.ID, prof, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/materiais/"+rasc.ID, prof, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("GET", "/materiais/"+pub.ID, prof, nil), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.js("PUT", "/aulas/"+aula.ID, prof, map[string]any{"dataAula": "2026-03-01", "numero": 1, "titulo": "Única"}), 404, "NAO_ENCONTRADO")
	esperarProblema(t, a.req("GET", "/anexos/"+peq.ID+"/download", prof, nil, ""), 404, "NAO_ENCONTRADO")
	if a.contarBlobs("", peq.ID) != 0 {
		t.Fatal("BLOB da matéria excluída continua no banco")
	}
	if _, err := os.Stat(arqGrande); !os.IsNotExist(err) {
		t.Fatal("arquivo da matéria excluída continua no disco")
	}
	if depois := turmaPorNome(t, a.turmas(prof), "ADS-3A Noturno"); depois.TotalMateriais != antes || depois.TotalMaterias != 2 {
		t.Fatalf("turma depois da exclusão: %+v", depois)
	}
}

func TestAulaDeOutraMateria(t *testing.T) {
	a := novoAmbiente(t)
	prof := a.login("prof@aulahub.dev")
	bdm := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	es := a.materiaDoSeed(prof, "ADS-3A Noturno", "Engenharia de Software")
	aulaES := a.aulas(prof, es.ID)[0]
	aulaBD := a.aulas(prof, bdm.ID)[0]

	p := esperarProblema(t, a.multipart("/materias/"+bdm.ID+"/materiais", prof, map[string]string{"tipo": "OUTRO", "titulo": "Fora da matéria", "aulaId": aulaES.ID}), 422, "VALIDACAO")
	if p.Detail != "Aula não pertence a esta matéria." || p.Errors[0].Field != "aulaId" {
		t.Fatalf("%+v", p)
	}
	r := a.multipart("/materias/"+bdm.ID+"/materiais", prof, map[string]string{"tipo": "OUTRO", "titulo": "Na matéria", "aulaId": aulaBD.ID})
	esperar(t, r, 201)
	var m servico.Material
	r.json(t, &m)
	esperarProblema(t, a.js("PUT", "/materiais/"+m.ID, prof, map[string]string{"tipo": "OUTRO", "titulo": "Na matéria", "aulaId": aulaES.ID}), 422, "VALIDACAO")
	// filtros continuam valendo dentro da matéria
	if ms := a.materiais(prof, bdm.ID, "?aulaId="+aulaBD.ID); len(ms) != 2 {
		t.Fatalf("materiais da aula 1: %d", len(ms))
	}
	if ms := a.materiais(prof, es.ID, "?q=resumo"); len(ms) != 0 {
		t.Fatal("busca vazou materiais de outra matéria")
	}
}

func (a *ambiente) buscar(token, q string) []servico.ResultadoBusca {
	a.t.Helper()
	r := a.js("GET", "/busca?q="+url.QueryEscape(q), token, nil)
	esperar(a.t, r, 200)
	if !bytes.HasPrefix(bytes.TrimSpace(r.corpo), []byte("[")) {
		a.t.Fatalf("busca não devolveu array: %s", r.corpo)
	}
	var out []servico.ResultadoBusca
	r.json(a.t, &out)
	return out
}

func acharResultado(rs []servico.ResultadoBusca, tipo, titulo string) *servico.ResultadoBusca {
	for i := range rs {
		if rs[i].Tipo == tipo && rs[i].Titulo == titulo {
			return &rs[i]
		}
	}
	return nil
}

func TestBuscaGlobal(t *testing.T) {
	a := novoAmbiente(t)
	prof, aluno := a.login("prof@aulahub.dev"), a.login("aluno@aulahub.dev")
	esperarProblema(t, a.js("GET", "/busca?q=banco", "", nil), 401, "NAO_AUTENTICADO")

	// termo curto (após trim) → []
	for _, q := range []string{"", "a", "  b  "} {
		if rs := a.buscar(prof, q); len(rs) != 0 {
			t.Fatalf("termo %q: %+v", q, rs)
		}
	}

	bdm := a.materiaDoSeed(prof, "ADS-3A Noturno", "Banco de Dados II")
	r := a.multipart("/materias/"+bdm.ID+"/materiais", prof, map[string]string{"tipo": "OUTRO", "titulo": "Normalizacao extra"})
	esperar(t, r, 201)

	// sem acento/caixa; professor vê rascunho com status
	rs := a.buscar(prof, "NORMALIZAÇÃO")
	extra := acharResultado(rs, "MATERIAL", "Normalizacao extra")
	if extra == nil || extra.Status != "RASCUNHO" || extra.TipoMaterial != "OUTRO" || extra.Caminho != "ADS-3A Noturno › Banco de Dados II" {
		t.Fatalf("professor: %+v", rs)
	}
	m := acharResultado(rs, "MATERIA", "Banco de Dados II") // pela descrição
	if m == nil || m.Caminho != "ADS-3A Noturno" || m.ID != bdm.ID {
		t.Fatalf("matéria: %+v", rs)
	}
	// ordem: MATERIA antes de MATERIAL; prefixo antes; depois alfabética
	var mats []string
	for i, x := range rs {
		if i > 0 && x.Tipo == "MATERIA" && rs[i-1].Tipo == "MATERIAL" {
			t.Fatalf("grupos fora de ordem: %+v", rs)
		}
		if x.Tipo == "MATERIAL" {
			mats = append(mats, x.Titulo)
		}
	}
	// "Lista…" casa pelo anexo lista-normalizacao.pdf; "Resumo…" pela descrição
	if len(mats) != 3 || mats[0] != "Normalizacao extra" || mats[1] != "Lista de exercícios — 1FN e 2FN" || mats[2] != "Resumo para a P1" {
		t.Fatalf("materiais: %v", mats)
	}

	// aluno não vê rascunho nem recebe status
	rs = a.buscar(aluno, "normalização")
	if acharResultado(rs, "MATERIAL", "Normalizacao extra") != nil {
		t.Fatal("aluno achou rascunho")
	}
	for _, x := range rs {
		if x.Status != "" {
			t.Fatalf("aluno recebeu status: %+v", x)
		}
	}
	if len(a.buscar(aluno, "Índices")) != 0 {
		t.Fatal("aluno achou o rascunho do seed")
	}
	if x := acharResultado(a.buscar(prof, "indices"), "MATERIAL", "Slides — Aula 04 — Índices"); x == nil || x.Status != "RASCUNHO" {
		t.Fatal("professor não achou o rascunho do seed")
	}
	tr := acharResultado(a.buscar(aluno, "ads-3a"), "TURMA", "ADS-3A Noturno")
	if tr == nil || tr.Caminho != "2026.2" {
		t.Fatalf("turma: %+v", tr)
	}

	// aluno de outra turma: não vê a turma nem os materiais dela
	cad := a.js("POST", "/auth/cadastro", "", map[string]string{"nome": "Aluna Nova", "email": "nova@x.com", "senha": "segredo1", "papel": "ALUNO"})
	esperar(t, cad, 201)
	var s servico.Sessao
	cad.json(t, &s)
	si := turmaPorNome(t, a.turmas(prof), "SI-4A Noturno")
	var det servico.Turma
	a.js("GET", "/turmas/"+si.ID, prof, nil).json(t, &det)
	esperar(t, a.js("POST", "/turmas/entrar", s.Token, map[string]string{"codigo": det.CodigoConvite}), 200)
	if rs := a.buscar(s.Token, "ADS-3A"); len(rs) != 0 {
		t.Fatalf("aluna de outra turma viu: %+v", rs)
	}
	if rs := a.buscar(s.Token, "normalização"); len(rs) != 0 {
		t.Fatalf("aluna de outra turma viu: %+v", rs)
	}
	if acharResultado(a.buscar(s.Token, "SI-4A"), "TURMA", "SI-4A Noturno") == nil {
		t.Fatal("aluna não achou a própria turma")
	}

	// sala isolada nos dois sentidos
	sala := criarSala(t, a)
	var sp servico.Sessao
	a.js("POST", "/salas/"+sala.Token+"/entrar", "", map[string]string{"papel": "PROFESSOR"}).json(t, &sp)
	idsPrincipal := map[string]bool{}
	for _, x := range a.buscar(prof, "noturno") {
		idsPrincipal[x.ID] = true
	}
	rsSala := a.buscar(sp.Token, "noturno")
	if len(rsSala) != 2 {
		t.Fatalf("sala: %+v", rsSala)
	}
	for _, x := range rsSala {
		if idsPrincipal[x.ID] {
			t.Fatal("sala e principal compartilham resultado")
		}
	}
	if acharResultado(a.buscar(sp.Token, "normalizacao extra"), "MATERIAL", "Normalizacao extra") != nil {
		t.Fatal("sala viu material do principal")
	}
	bdSala := a.materiaDoSeed(sp.Token, "ADS-3A Noturno", "Banco de Dados II")
	esperar(t, a.multipart("/materias/"+bdSala.ID+"/materiais", sp.Token, map[string]string{"tipo": "OUTRO", "titulo": "Exclusivo da sala"}), 201)
	if len(a.buscar(prof, "exclusivo da sala")) != 0 {
		t.Fatal("principal viu material da sala")
	}
	if len(a.buscar(sp.Token, "exclusivo da sala")) != 1 {
		t.Fatal("sala não achou o próprio material")
	}
}

func TestBuscaOrdemELimite(t *testing.T) {
	a := novoAmbiente(t)
	prof := a.login("prof@aulahub.dev")
	var turmaID string
	for _, nome := range []string{"Zeta Lote", "Lote Beta", "Lote Alfa", "Lote Ômega", "Lote Delta", "Lote Gama"} {
		r := a.js("POST", "/turmas", prof, map[string]string{"nome": nome, "periodo": "2026.1"})
		esperar(t, r, 201)
		var tt servico.Turma
		r.json(t, &tt)
		turmaID = tt.ID
	}
	var materiaID string
	for i := 1; i <= 8; i++ {
		r := a.js("POST", "/turmas/"+turmaID+"/materias", prof, map[string]string{"nome": fmt.Sprintf("Lote matéria %d", i)})
		esperar(t, r, 201)
		var mt servico.Materia
		r.json(t, &mt)
		materiaID = mt.ID
	}
	for i := 1; i <= 10; i++ {
		esperar(t, a.multipart("/materias/"+materiaID+"/materiais", prof, map[string]string{"tipo": "OUTRO", "titulo": fmt.Sprintf("Lote material %02d", i)}), 201)
	}

	rs := a.buscar(prof, "lote")
	if len(rs) != 20 {
		t.Fatalf("total: %d", len(rs))
	}
	cont := map[string]int{}
	for _, x := range rs {
		cont[x.Tipo]++
	}
	if cont["TURMA"] != 5 || cont["MATERIA"] != 7 || cont["MATERIAL"] != 8 {
		t.Fatalf("por grupo: %v", cont)
	}
	ordem := []string{"TURMA", "MATERIA", "MATERIAL"}
	g := 0
	for _, x := range rs {
		for g < len(ordem) && ordem[g] != x.Tipo {
			g++
		}
		if g == len(ordem) {
			t.Fatalf("grupos fora de ordem: %+v", rs)
		}
	}
	// prefixo antes, depois alfabética pt-BR ("Ômega" junto do "O"); "Zeta Lote" só contém
	want := []string{"Lote Alfa", "Lote Beta", "Lote Delta", "Lote Gama", "Lote Ômega"}
	for i, w := range want {
		if rs[i].Titulo != w {
			t.Fatalf("turmas: %+v", rs[:5])
		}
	}
	if rs[5].Titulo != "Lote matéria 1" || rs[11].Titulo != "Lote matéria 7" || rs[12].Titulo != "Lote material 01" || rs[19].Titulo != "Lote material 08" {
		t.Fatalf("ordem: %+v", rs)
	}
	// "Zeta Lote" aparece quando é o único que casa
	if rs := a.buscar(prof, "zeta"); len(rs) != 1 || rs[0].Titulo != "Zeta Lote" {
		t.Fatalf("zeta: %+v", rs)
	}
}
