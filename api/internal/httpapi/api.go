// Package httpapi expõe o serviço em HTTP (prefixo /api/v1).
package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strings"
	"time"

	"aulahub/api/internal/arquivos"
	"aulahub/api/internal/config"
	"aulahub/api/internal/servico"
)

const (
	limiteJSON  = 1 << 20  // 1 MiB
	limiteCampo = 64 << 10 // por campo de texto do multipart
)

// API junta serviço, disco e configuração.
type API struct {
	svc   *servico.Servico
	disco *arquivos.Disco
	cfg   config.Config
	log   *slog.Logger
	salas *limitador
}

// LimiteSalasPorHora é quantas salas um IP pode criar por hora.
const LimiteSalasPorHora = 10

// Novo monta o http.Handler completo.
func Novo(svc *servico.Servico, disco *arquivos.Disco, cfg config.Config, log *slog.Logger) http.Handler {
	a := &API{svc: svc, disco: disco, cfg: cfg, log: log, salas: novoLimitador(LimiteSalasPorHora, time.Hour)}
	mux := http.NewServeMux()
	p := "/api/v1"
	rota := func(padrao string, h http.HandlerFunc) {
		metodo, caminho, _ := strings.Cut(padrao, " ")
		mux.HandleFunc(metodo+" "+p+caminho, h)
	}
	auth := a.autenticado

	rota("GET /health", a.health)
	rota("POST /auth/cadastro", a.cadastro)
	rota("POST /auth/login", a.login)
	rota("GET /auth/sessao", auth(a.sessao))
	rota("POST /auth/trocar-papel", auth(a.trocarPapel))

	rota("POST /salas", a.limitarSalas(a.criarSala))
	rota("GET /salas/{token}", a.obterSala)
	rota("POST /salas/{token}/entrar", a.entrarSala)
	rota("POST /salas/{token}/encerrar", a.encerrarSala)

	rota("GET /turmas", auth(a.listarTurmas))
	rota("POST /turmas", auth(a.criarTurma))
	rota("POST /turmas/entrar", auth(a.entrarTurma))
	rota("GET /turmas/{id}", auth(a.obterTurma))
	rota("PUT /turmas/{id}", auth(a.atualizarTurma))

	rota("GET /turmas/{id}/materias", auth(a.listarMaterias))
	rota("POST /turmas/{id}/materias", auth(a.criarMateria))
	rota("GET /materias/{id}", auth(a.obterMateria))
	rota("PUT /materias/{id}", auth(a.atualizarMateria))
	rota("DELETE /materias/{id}", auth(a.excluirMateria))

	rota("GET /materias/{id}/aulas", auth(a.listarAulas))
	rota("POST /materias/{id}/aulas", auth(a.criarAula))
	rota("PUT /aulas/{id}", auth(a.atualizarAula))
	rota("DELETE /aulas/{id}", auth(a.excluirAula))

	rota("GET /materias/{id}/materiais", auth(a.listarMateriais))
	rota("POST /materias/{id}/materiais", auth(a.criarMaterial))
	rota("GET /materiais/{id}", auth(a.obterMaterial))
	rota("PUT /materiais/{id}", auth(a.atualizarMaterial))
	rota("POST /materiais/{id}/publicar", auth(a.publicar))
	rota("POST /materiais/{id}/arquivar", auth(a.arquivar))
	rota("DELETE /materiais/{id}", auth(a.excluirMaterial))
	rota("POST /materiais/{id}/anexos", auth(a.adicionarAnexos))
	rota("DELETE /materiais/{id}/anexos/{anexoId}", auth(a.removerAnexo))
	rota("GET /anexos/{id}/download", auth(a.baixarAnexo))

	rota("GET /busca", auth(a.buscar))

	mux.Handle("/", spa(cfg.WebDir))
	return a.base(mux)
}

type handlerAutenticado func(http.ResponseWriter, *http.Request, *servico.Ator)

func (a *API) autenticado(h handlerAutenticado) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := ""
		if v := r.Header.Get("Authorization"); len(v) > 7 && strings.EqualFold(v[:7], "Bearer ") {
			token = strings.TrimSpace(v[7:])
		}
		ator, err := a.svc.Autenticar(r.Context(), token)
		if err != nil {
			a.responderErro(w, r, err)
			return
		}
		h(w, r, ator)
	}
}

func (a *API) lerJSON(w http.ResponseWriter, r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(w, r.Body, limiteJSON)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(v); err != nil {
		var mb *http.MaxBytesError
		if errors.As(err, &mb) {
			return err
		}
		return &erroDeCorpo{status: http.StatusBadRequest, msg: "Corpo da requisição inválido (JSON esperado)."}
	}
	return nil
}

// responder escreve v com status ou o erro como Problem Details.
func (a *API) responder(w http.ResponseWriter, r *http.Request, status int, v any, err error) {
	if err != nil {
		a.responderErro(w, r, err)
		return
	}
	if v == nil {
		w.WriteHeader(status)
		return
	}
	escreverJSON(w, status, v)
}

// ---------- saúde e auth ----------

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	escreverJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) cadastro(w http.ResponseWriter, r *http.Request) {
	var in servico.CadastroInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	s, err := a.svc.Cadastrar(r.Context(), in)
	a.responder(w, r, http.StatusCreated, s, err)
}

func (a *API) login(w http.ResponseWriter, r *http.Request) {
	var in struct{ Email, Senha string }
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	s, err := a.svc.Login(r.Context(), in.Email, in.Senha)
	a.responder(w, r, http.StatusOK, s, err)
}

func (a *API) sessao(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	escreverJSON(w, http.StatusOK, a.svc.SessaoAtual(at))
}

func (a *API) trocarPapel(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in struct{ Papel string }
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	s, err := a.svc.TrocarPapel(r.Context(), at, in.Papel)
	a.responder(w, r, http.StatusOK, s, err)
}

// ---------- salas ----------

func (a *API) criarSala(w http.ResponseWriter, r *http.Request) {
	s, err := a.svc.CriarSala(r.Context())
	if err == nil {
		w.Header().Set("Cache-Control", "no-store")
	}
	a.responder(w, r, http.StatusCreated, s, err)
}

func (a *API) obterSala(w http.ResponseWriter, r *http.Request) {
	s, err := a.svc.ObterSala(r.Context(), r.PathValue("token"))
	a.responder(w, r, http.StatusOK, s, err)
}

func (a *API) entrarSala(w http.ResponseWriter, r *http.Request) {
	var in struct{ Papel string }
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	s, err := a.svc.EntrarSala(r.Context(), r.PathValue("token"), in.Papel)
	a.responder(w, r, http.StatusOK, s, err)
}

func (a *API) encerrarSala(w http.ResponseWriter, r *http.Request) {
	err := a.svc.EncerrarSala(r.Context(), r.PathValue("token"), r.Header.Get("X-Chave-Apresentador"))
	a.responder(w, r, http.StatusNoContent, nil, err)
}

// ---------- turmas ----------

func (a *API) listarTurmas(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ListarTurmas(r.Context(), at)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) criarTurma(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.TurmaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.CriarTurma(r.Context(), at, in)
	a.responder(w, r, http.StatusCreated, v, err)
}

func (a *API) obterTurma(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ObterTurma(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) atualizarTurma(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.TurmaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.AtualizarTurma(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) entrarTurma(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in struct{ Codigo string }
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.EntrarPorCodigo(r.Context(), at, in.Codigo)
	a.responder(w, r, http.StatusOK, v, err)
}

// ---------- matérias ----------

func (a *API) listarMaterias(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ListarMaterias(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) criarMateria(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.MateriaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.CriarMateria(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusCreated, v, err)
}

func (a *API) obterMateria(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ObterMateria(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) atualizarMateria(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.MateriaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.AtualizarMateria(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) excluirMateria(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	a.responder(w, r, http.StatusNoContent, nil, a.svc.ExcluirMateria(r.Context(), at, r.PathValue("id")))
}

// ---------- aulas ----------

func (a *API) listarAulas(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ListarAulas(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) criarAula(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.AulaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.CriarAula(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusCreated, v, err)
}

func (a *API) atualizarAula(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.AulaInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.AtualizarAula(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) excluirAula(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	a.responder(w, r, http.StatusNoContent, nil, a.svc.ExcluirAula(r.Context(), at, r.PathValue("id")))
}

// ---------- materiais ----------

func (a *API) listarMateriais(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	q := r.URL.Query()
	f := servico.FiltrosMaterial{AulaID: q.Get("aulaId"), Tipo: q.Get("tipo"), Status: q.Get("status"), Q: q.Get("q")}
	v, err := a.svc.ListarMateriais(r.Context(), at, r.PathValue("id"), f)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) buscar(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.Buscar(r.Context(), at, r.URL.Query().Get("q"))
	a.responder(w, r, http.StatusOK, v, err)
}

// envio é o conteúdo de um multipart de material.
type envio struct {
	campos   map[string]string
	arquivos []*arquivos.Recebido
}

func (e *envio) descartar() {
	for _, f := range e.arquivos {
		f.Descartar()
	}
}

// lerMultipart grava as partes "arquivos" em temporários validados e guarda os
// campos de texto. Partes além do máximo são descartadas sem gravar.
func (a *API) lerMultipart(w http.ResponseWriter, r *http.Request) (*envio, error) {
	r.Body = http.MaxBytesReader(w, r.Body, a.cfg.MaxUploadBytes)
	mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mt != "multipart/form-data" {
		return nil, servico.Invalido("Envie os dados como multipart/form-data.", "")
	}
	mr, err := r.MultipartReader()
	if err != nil {
		return nil, servico.Invalido("Envie os dados como multipart/form-data.", "")
	}
	e := &envio{campos: map[string]string{}}
	for {
		part, err := mr.NextPart()
		if err == io.EOF {
			return e, nil
		}
		if err != nil {
			e.descartar()
			return nil, err
		}
		nome := part.FormName()
		arquivo := part.FileName()
		switch {
		case nome == "arquivos" && arquivo != "":
			if len(e.arquivos) >= arquivos.MaxArquivosPorEnvio {
				_, err = io.Copy(io.Discard, part)
				e.arquivos = append(e.arquivos, &arquivos.Recebido{Nome: arquivo, Erro: "excedente"})
			} else {
				var rec *arquivos.Recebido
				rec, err = a.disco.Receber(part, arquivo)
				if rec != nil {
					e.arquivos = append(e.arquivos, rec)
				}
			}
		case arquivo == "":
			var b []byte
			b, err = io.ReadAll(io.LimitReader(part, limiteCampo+1))
			if err == nil && len(b) > limiteCampo {
				err = &erroDeCorpo{status: http.StatusRequestEntityTooLarge, msg: fmt.Sprintf("O campo %s é grande demais.", nome)}
			}
			e.campos[nome] = string(b)
		default:
			_, err = io.Copy(io.Discard, part)
		}
		part.Close()
		if err != nil {
			e.descartar()
			return nil, err
		}
	}
}

func (a *API) criarMaterial(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	materiaID := r.PathValue("id")
	if err := a.svc.ExigirProfessorDaMateria(r.Context(), at, materiaID); err != nil {
		a.responderErro(w, r, err)
		return
	}
	e, err := a.lerMultipart(w, r)
	if err != nil {
		a.responderErro(w, r, err)
		return
	}
	defer e.descartar()
	in := servico.MaterialInput{AulaID: e.campos["aulaId"], Tipo: e.campos["tipo"], Titulo: e.campos["titulo"],
		Descricao: e.campos["descricao"], LinkExterno: e.campos["linkExterno"]}
	v, err := a.svc.CriarMaterial(r.Context(), at, materiaID, in, e.campos["acao"], e.arquivos)
	a.responder(w, r, http.StatusCreated, v, err)
}

func (a *API) obterMaterial(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.ObterMaterial(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) atualizarMaterial(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	var in servico.MaterialInput
	if err := a.lerJSON(w, r, &in); err != nil {
		a.responderErro(w, r, err)
		return
	}
	v, err := a.svc.AtualizarMaterial(r.Context(), at, r.PathValue("id"), in)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) publicar(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.Publicar(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) arquivar(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.Arquivar(r.Context(), at, r.PathValue("id"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) excluirMaterial(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	a.responder(w, r, http.StatusNoContent, nil, a.svc.ExcluirMaterial(r.Context(), at, r.PathValue("id")))
}

func (a *API) adicionarAnexos(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	id := r.PathValue("id")
	if err := a.svc.ExigirProfessorDoMaterial(r.Context(), at, id); err != nil {
		a.responderErro(w, r, err)
		return
	}
	e, err := a.lerMultipart(w, r)
	if err != nil {
		a.responderErro(w, r, err)
		return
	}
	defer e.descartar()
	v, err := a.svc.AdicionarAnexos(r.Context(), at, id, e.arquivos)
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) removerAnexo(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	v, err := a.svc.RemoverAnexo(r.Context(), at, r.PathValue("id"), r.PathValue("anexoId"))
	a.responder(w, r, http.StatusOK, v, err)
}

func (a *API) baixarAnexo(w http.ResponseWriter, r *http.Request, at *servico.Ator) {
	x, f, err := a.svc.AbrirAnexo(r.Context(), at, r.PathValue("id"))
	if err != nil {
		a.responderErro(w, r, err)
		return
	}
	defer f.Close()
	h := w.Header()
	h.Set("Content-Type", x.MimeType)
	h.Set("Content-Disposition", contentDisposition(x.NomeOriginal))
	h.Set("Cache-Control", "private, no-store")
	h.Set("Content-Security-Policy", "sandbox")
	http.ServeContent(w, r, "", time.Time{}, f)
}

// contentDisposition monta attachment com fallback ASCII e filename* (RFC 6266/5987).
func contentDisposition(nome string) string {
	var ascii strings.Builder
	for _, c := range nome {
		if c < 0x20 || c > 0x7e || c == '"' || c == '\\' {
			ascii.WriteByte('_')
		} else {
			ascii.WriteRune(c)
		}
	}
	var enc strings.Builder
	for _, b := range []byte(nome) {
		if b < 0x80 && (b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z' || b >= '0' && b <= '9' || strings.IndexByte("!#$&+-.^_`|~", b) >= 0) {
			enc.WriteByte(b)
		} else {
			fmt.Fprintf(&enc, "%%%02X", b)
		}
	}
	return fmt.Sprintf(`attachment; filename="%s"; filename*=UTF-8''%s`, ascii.String(), enc.String())
}

func formatar(n int64) string { return arquivos.FormatarBytes(n) }
