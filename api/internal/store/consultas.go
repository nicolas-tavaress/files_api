package store

import "database/sql"

// ---------- usuários ----------

// Usuario é uma linha de usuarios.
type Usuario struct {
	ID, Espaco, Nome, Email, Papel, SenhaHash, CriadoEm string
}

const colsUsuario = `id, espaco, nome, email, papel, senha_hash, criado_em`

func scanUsuario(r interface{ Scan(...any) error }) (*Usuario, error) {
	u := &Usuario{}
	if err := r.Scan(&u.ID, &u.Espaco, &u.Nome, &u.Email, &u.Papel, &u.SenhaHash, &u.CriadoEm); err != nil {
		return nil, naoEncontrado(err)
	}
	return u, nil
}

// InserirUsuario grava um usuário.
func (t *Tx) InserirUsuario(u *Usuario) error {
	_, err := t.exec(`INSERT INTO usuarios (`+colsUsuario+`) VALUES (?,?,?,?,?,?,?)`,
		u.ID, u.Espaco, u.Nome, u.Email, u.Papel, u.SenhaHash, u.CriadoEm)
	return err
}

// UsuarioPorID busca um usuário do espaço.
func (t *Tx) UsuarioPorID(esp, id string) (*Usuario, error) {
	return scanUsuario(t.row(`SELECT `+colsUsuario+` FROM usuarios WHERE espaco = ? AND id = ?`, esp, id))
}

// UsuarioPorEmail busca um usuário do espaço pelo email (já normalizado).
func (t *Tx) UsuarioPorEmail(esp, email string) (*Usuario, error) {
	return scanUsuario(t.row(`SELECT `+colsUsuario+` FROM usuarios WHERE espaco = ? AND email = ?`, esp, email))
}

// ContarUsuarios conta os usuários do espaço.
func (t *Tx) ContarUsuarios(esp string) (int, error) {
	var n int
	err := t.row(`SELECT COUNT(*) FROM usuarios WHERE espaco = ?`, esp).Scan(&n)
	return n, err
}

// NomesUsuarios devolve id → nome dos usuários informados no espaço.
func (t *Tx) NomesUsuarios(esp string, ids []string) (map[string]string, error) {
	out := map[string]string{}
	if len(ids) == 0 {
		return out, nil
	}
	args := []any{esp}
	for _, id := range ids {
		args = append(args, id)
	}
	rows, err := t.query(`SELECT id, nome FROM usuarios WHERE espaco = ? AND id IN (`+placeholders(len(ids))+`)`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, nome string
		if err := rows.Scan(&id, &nome); err != nil {
			return nil, err
		}
		out[id] = nome
	}
	return out, rows.Err()
}

// ---------- turmas ----------

// Turma é uma linha de turmas.
type Turma struct {
	ID, Espaco, Nome, Periodo, CodigoConvite, CriadaEm string
}

const colsTurma = `id, espaco, nome, periodo, codigo_convite, criada_em`

func scanTurma(r interface{ Scan(...any) error }) (*Turma, error) {
	x := &Turma{}
	if err := r.Scan(&x.ID, &x.Espaco, &x.Nome, &x.Periodo, &x.CodigoConvite, &x.CriadaEm); err != nil {
		return nil, naoEncontrado(err)
	}
	return x, nil
}

func scanTurmas(rows *sql.Rows, err error) ([]*Turma, error) {
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Turma
	for rows.Next() {
		x, err := scanTurma(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// InserirTurma grava uma turma.
func (t *Tx) InserirTurma(x *Turma) error {
	_, err := t.exec(`INSERT INTO turmas (`+colsTurma+`) VALUES (?,?,?,?,?,?)`,
		x.ID, x.Espaco, x.Nome, x.Periodo, x.CodigoConvite, x.CriadaEm)
	return err
}

// AtualizarTurma grava nome e período.
func (t *Tx) AtualizarTurma(x *Turma) error {
	return afetou(t.exec(`UPDATE turmas SET nome = ?, periodo = ? WHERE espaco = ? AND id = ?`,
		x.Nome, x.Periodo, x.Espaco, x.ID))
}

// TurmaPorID busca uma turma do espaço.
func (t *Tx) TurmaPorID(esp, id string) (*Turma, error) {
	return scanTurma(t.row(`SELECT `+colsTurma+` FROM turmas WHERE espaco = ? AND id = ?`, esp, id))
}

// TurmaPorCodigo busca uma turma do espaço pelo código de convite.
func (t *Tx) TurmaPorCodigo(esp, codigo string) (*Turma, error) {
	return scanTurma(t.row(`SELECT `+colsTurma+` FROM turmas WHERE espaco = ? AND codigo_convite = ?`, esp, codigo))
}

// TurmasDoUsuario lista as turmas em que o usuário é professor ou aluno.
func (t *Tx) TurmasDoUsuario(esp, usuarioID string) ([]*Turma, error) {
	return scanTurmas(t.query(`SELECT `+colsTurma+` FROM turmas WHERE espaco = ? AND id IN
		(SELECT turma_id FROM turma_membros WHERE espaco = ? AND usuario_id = ?) ORDER BY rowid`, esp, esp, usuarioID))
}

// InserirMembro vincula um usuário à turma (idempotente).
func (t *Tx) InserirMembro(esp, turmaID, usuarioID, papel string) error {
	_, err := t.exec(`INSERT OR IGNORE INTO turma_membros (espaco, turma_id, usuario_id, papel) VALUES (?,?,?,?)`,
		esp, turmaID, usuarioID, papel)
	return err
}

// Membros lista os ids dos membros com o papel, na ordem de inclusão.
func (t *Tx) Membros(esp, turmaID, papel string) ([]string, error) {
	return listaStrings(t.query(`SELECT usuario_id FROM turma_membros WHERE espaco = ? AND turma_id = ? AND papel = ? ORDER BY seq`,
		esp, turmaID, papel))
}

// PapelNaTurma devolve PROFESSOR, ALUNO ou "" (sem vínculo).
func (t *Tx) PapelNaTurma(esp, turmaID, usuarioID string) (string, error) {
	var p string
	err := t.row(`SELECT papel FROM turma_membros WHERE espaco = ? AND turma_id = ? AND usuario_id = ?`,
		esp, turmaID, usuarioID).Scan(&p)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return p, err
}

// ---------- matérias ----------

// Materia é uma linha de materias.
type Materia struct {
	ID, Espaco, TurmaID, Nome, Descricao, CriadaEm string
}

const colsMateria = `id, espaco, turma_id, nome, COALESCE(descricao, ''), criada_em`

func scanMateria(r interface{ Scan(...any) error }) (*Materia, error) {
	x := &Materia{}
	if err := r.Scan(&x.ID, &x.Espaco, &x.TurmaID, &x.Nome, &x.Descricao, &x.CriadaEm); err != nil {
		return nil, naoEncontrado(err)
	}
	return x, nil
}

// InserirMateria grava uma matéria.
func (t *Tx) InserirMateria(x *Materia) error {
	_, err := t.exec(`INSERT INTO materias (id, espaco, turma_id, nome, descricao, criada_em) VALUES (?,?,?,?,?,?)`,
		x.ID, x.Espaco, x.TurmaID, x.Nome, nulo(x.Descricao), x.CriadaEm)
	return err
}

// AtualizarMateria grava nome e descrição.
func (t *Tx) AtualizarMateria(x *Materia) error {
	return afetou(t.exec(`UPDATE materias SET nome = ?, descricao = ? WHERE espaco = ? AND id = ?`,
		x.Nome, nulo(x.Descricao), x.Espaco, x.ID))
}

// MateriaPorID busca uma matéria do espaço.
func (t *Tx) MateriaPorID(esp, id string) (*Materia, error) {
	return scanMateria(t.row(`SELECT `+colsMateria+` FROM materias WHERE espaco = ? AND id = ?`, esp, id))
}

// MateriasDaTurma lista as matérias da turma na ordem de criação.
func (t *Tx) MateriasDaTurma(esp, turmaID string) ([]*Materia, error) {
	rows, err := t.query(`SELECT `+colsMateria+` FROM materias WHERE espaco = ? AND turma_id = ? ORDER BY rowid`, esp, turmaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Materia
	for rows.Next() {
		x, err := scanMateria(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// ContarAulasPorMateria devolve materia_id → nº de aulas, para a turma.
func (t *Tx) ContarAulasPorMateria(esp, turmaID string) (map[string]int, error) {
	rows, err := t.query(`SELECT materia_id, COUNT(*) FROM aulas WHERE espaco = ? AND turma_id = ? GROUP BY materia_id`, esp, turmaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			return nil, err
		}
		out[id] = n
	}
	return out, rows.Err()
}

// MateriaTemPublicado diz se a matéria tem material PUBLICADO.
func (t *Tx) MateriaTemPublicado(esp, materiaID string) (bool, error) {
	var n int
	err := t.row(`SELECT COUNT(*) FROM materiais WHERE espaco = ? AND materia_id = ? AND status = 'PUBLICADO'`, esp, materiaID).Scan(&n)
	return n > 0, err
}

// ExcluirMateria apaga a matéria com seus materiais (anexos e BLOBs por
// cascata) e aulas. Os arquivos em disco ficam a cargo de quem chama.
func (t *Tx) ExcluirMateria(esp, id string) error {
	if _, err := t.exec(`DELETE FROM materiais WHERE espaco = ? AND materia_id = ?`, esp, id); err != nil {
		return err
	}
	if _, err := t.exec(`DELETE FROM aulas WHERE espaco = ? AND materia_id = ?`, esp, id); err != nil {
		return err
	}
	return afetou(t.exec(`DELETE FROM materias WHERE espaco = ? AND id = ?`, esp, id))
}

// ---------- aulas ----------

// Aula é uma linha de aulas.
type Aula struct {
	ID, Espaco, TurmaID, MateriaID, DataAula string
	Numero                                   int64
	Titulo, Descricao                        string
}

const colsAula = `id, espaco, turma_id, materia_id, data_aula, numero, titulo, COALESCE(descricao, '')`

func scanAula(r interface{ Scan(...any) error }) (*Aula, error) {
	a := &Aula{}
	if err := r.Scan(&a.ID, &a.Espaco, &a.TurmaID, &a.MateriaID, &a.DataAula, &a.Numero, &a.Titulo, &a.Descricao); err != nil {
		return nil, naoEncontrado(err)
	}
	return a, nil
}

// InserirAula grava uma aula.
func (t *Tx) InserirAula(a *Aula) error {
	_, err := t.exec(`INSERT INTO aulas (id, espaco, turma_id, materia_id, data_aula, numero, titulo, descricao) VALUES (?,?,?,?,?,?,?,?)`,
		a.ID, a.Espaco, a.TurmaID, a.MateriaID, a.DataAula, a.Numero, a.Titulo, nulo(a.Descricao))
	return err
}

// AtualizarAula grava data, número, título e descrição.
func (t *Tx) AtualizarAula(a *Aula) error {
	return afetou(t.exec(`UPDATE aulas SET data_aula = ?, numero = ?, titulo = ?, descricao = ? WHERE espaco = ? AND id = ?`,
		a.DataAula, a.Numero, a.Titulo, nulo(a.Descricao), a.Espaco, a.ID))
}

// AulaPorID busca uma aula do espaço.
func (t *Tx) AulaPorID(esp, id string) (*Aula, error) {
	return scanAula(t.row(`SELECT `+colsAula+` FROM aulas WHERE espaco = ? AND id = ?`, esp, id))
}

// AulasDaMateria lista as aulas da matéria por número.
func (t *Tx) AulasDaMateria(esp, materiaID string) ([]*Aula, error) {
	rows, err := t.query(`SELECT `+colsAula+` FROM aulas WHERE espaco = ? AND materia_id = ? ORDER BY numero`, esp, materiaID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Aula
	for rows.Next() {
		a, err := scanAula(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// NumeroEmUso diz se outra aula da matéria já usa o número.
func (t *Tx) NumeroEmUso(esp, materiaID string, numero int64, excetoID string) (bool, error) {
	var n int
	err := t.row(`SELECT COUNT(*) FROM aulas WHERE espaco = ? AND materia_id = ? AND numero = ? AND id <> ?`,
		esp, materiaID, numero, excetoID).Scan(&n)
	return n > 0, err
}

// ExcluirAula apaga a aula.
func (t *Tx) ExcluirAula(esp, id string) error {
	return afetou(t.exec(`DELETE FROM aulas WHERE espaco = ? AND id = ?`, esp, id))
}

// ---------- materiais ----------

// Material é uma linha de materiais.
type Material struct {
	ID, Espaco, TurmaID, MateriaID, AulaID, Tipo, Titulo, Descricao, LinkExterno, Status string
	PublicadoEm, AutorID, CriadoEm, AtualizadoEm                                         string
}

const colsMaterial = `id, espaco, turma_id, materia_id, COALESCE(aula_id, ''), tipo, titulo, COALESCE(descricao, ''),
	COALESCE(link_externo, ''), status, COALESCE(publicado_em, ''), autor_id, criado_em, atualizado_em`

func scanMaterial(r interface{ Scan(...any) error }) (*Material, error) {
	m := &Material{}
	if err := r.Scan(&m.ID, &m.Espaco, &m.TurmaID, &m.MateriaID, &m.AulaID, &m.Tipo, &m.Titulo, &m.Descricao, &m.LinkExterno,
		&m.Status, &m.PublicadoEm, &m.AutorID, &m.CriadoEm, &m.AtualizadoEm); err != nil {
		return nil, naoEncontrado(err)
	}
	return m, nil
}

// InserirMaterial grava um material.
func (t *Tx) InserirMaterial(m *Material) error {
	_, err := t.exec(`INSERT INTO materiais (id, espaco, turma_id, materia_id, aula_id, tipo, titulo, descricao, link_externo, status,
		publicado_em, autor_id, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		m.ID, m.Espaco, m.TurmaID, m.MateriaID, nulo(m.AulaID), m.Tipo, m.Titulo, nulo(m.Descricao), nulo(m.LinkExterno), m.Status,
		nulo(m.PublicadoEm), m.AutorID, m.CriadoEm, m.AtualizadoEm)
	return err
}

// AtualizarMaterial grava todos os campos mutáveis.
func (t *Tx) AtualizarMaterial(m *Material) error {
	return afetou(t.exec(`UPDATE materiais SET aula_id = ?, tipo = ?, titulo = ?, descricao = ?, link_externo = ?,
		status = ?, publicado_em = ?, atualizado_em = ? WHERE espaco = ? AND id = ?`,
		nulo(m.AulaID), m.Tipo, m.Titulo, nulo(m.Descricao), nulo(m.LinkExterno), m.Status, nulo(m.PublicadoEm),
		m.AtualizadoEm, m.Espaco, m.ID))
}

// MaterialPorID busca um material do espaço.
func (t *Tx) MaterialPorID(esp, id string) (*Material, error) {
	return scanMaterial(t.row(`SELECT `+colsMaterial+` FROM materiais WHERE espaco = ? AND id = ?`, esp, id))
}

// MateriaisDaTurma lista os materiais da turma (todas as matérias) na ordem de criação.
func (t *Tx) MateriaisDaTurma(esp, turmaID string) ([]*Material, error) {
	return scanMateriais(t.query(`SELECT `+colsMaterial+` FROM materiais WHERE espaco = ? AND turma_id = ? ORDER BY rowid`, esp, turmaID))
}

// MateriaisDaMateria lista os materiais da matéria na ordem de criação.
func (t *Tx) MateriaisDaMateria(esp, materiaID string) ([]*Material, error) {
	return scanMateriais(t.query(`SELECT `+colsMaterial+` FROM materiais WHERE espaco = ? AND materia_id = ? ORDER BY rowid`, esp, materiaID))
}

func scanMateriais(rows *sql.Rows, err error) ([]*Material, error) {
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Material
	for rows.Next() {
		m, err := scanMaterial(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

// AulaTemPublicado diz se a aula tem material PUBLICADO.
func (t *Tx) AulaTemPublicado(esp, aulaID string) (bool, error) {
	var n int
	err := t.row(`SELECT COUNT(*) FROM materiais WHERE espaco = ? AND aula_id = ? AND status = 'PUBLICADO'`, esp, aulaID).Scan(&n)
	return n > 0, err
}

// DesvincularAula tira a aula dos materiais que apontam para ela.
func (t *Tx) DesvincularAula(esp, aulaID string) error {
	_, err := t.exec(`UPDATE materiais SET aula_id = NULL WHERE espaco = ? AND aula_id = ?`, esp, aulaID)
	return err
}

// ExcluirMaterial apaga o material (e os anexos, por cascata).
func (t *Tx) ExcluirMaterial(esp, id string) error {
	return afetou(t.exec(`DELETE FROM materiais WHERE espaco = ? AND id = ?`, esp, id))
}

// ---------- anexos ----------

// Anexo é uma linha de anexos.
type Anexo struct {
	ID, Espaco, MaterialID, NomeOriginal, MimeType string
	TamanhoBytes                                   int64
	EnviadoEm                                      string
	// Armazenamento: ArmazenamentoBanco (BLOB em anexo_blobs) ou ArmazenamentoDisco.
	Armazenamento string
}

// Onde ficam os bytes de um anexo.
const (
	ArmazenamentoBanco = "BANCO"
	ArmazenamentoDisco = "DISCO"
)

const colsAnexo = `id, espaco, material_id, nome_original, mime_type, tamanho_bytes, enviado_em, armazenamento`

func scanAnexo(r interface{ Scan(...any) error }) (*Anexo, error) {
	a := &Anexo{}
	if err := r.Scan(&a.ID, &a.Espaco, &a.MaterialID, &a.NomeOriginal, &a.MimeType, &a.TamanhoBytes, &a.EnviadoEm, &a.Armazenamento); err != nil {
		return nil, naoEncontrado(err)
	}
	return a, nil
}

func scanAnexos(rows *sql.Rows, err error) ([]*Anexo, error) {
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Anexo
	for rows.Next() {
		a, err := scanAnexo(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// InserirAnexo grava um anexo.
func (t *Tx) InserirAnexo(a *Anexo) error {
	if a.Armazenamento == "" {
		a.Armazenamento = ArmazenamentoDisco
	}
	_, err := t.exec(`INSERT INTO anexos (`+colsAnexo+`) VALUES (?,?,?,?,?,?,?,?)`,
		a.ID, a.Espaco, a.MaterialID, a.NomeOriginal, a.MimeType, a.TamanhoBytes, a.EnviadoEm, a.Armazenamento)
	return err
}

// InserirBlob grava o conteúdo de um anexo armazenado no banco.
func (t *Tx) InserirBlob(esp, anexoID string, dados []byte) error {
	_, err := t.exec(`INSERT INTO anexo_blobs (anexo_id, espaco, dados) VALUES (?,?,?)`, anexoID, esp, dados)
	return err
}

// LerBlob devolve o conteúdo de um anexo armazenado no banco.
func (t *Tx) LerBlob(esp, anexoID string) ([]byte, error) {
	var dados []byte
	if err := t.row(`SELECT dados FROM anexo_blobs WHERE espaco = ? AND anexo_id = ?`, esp, anexoID).Scan(&dados); err != nil {
		return nil, naoEncontrado(err)
	}
	return dados, nil
}

// AnexoPorID busca um anexo do espaço.
func (t *Tx) AnexoPorID(esp, id string) (*Anexo, error) {
	return scanAnexo(t.row(`SELECT `+colsAnexo+` FROM anexos WHERE espaco = ? AND id = ?`, esp, id))
}

// AnexosDoMaterial lista os anexos na ordem de envio.
func (t *Tx) AnexosDoMaterial(esp, materialID string) ([]*Anexo, error) {
	return scanAnexos(t.query(`SELECT `+colsAnexo+` FROM anexos WHERE espaco = ? AND material_id = ? ORDER BY seq`, esp, materialID))
}

// AnexosDaMateria lista os anexos de todos os materiais da matéria, por material.
func (t *Tx) AnexosDaMateria(esp, materiaID string) (map[string][]*Anexo, error) {
	lista, err := scanAnexos(t.query(`SELECT `+colsAnexo+` FROM anexos WHERE espaco = ? AND material_id IN
		(SELECT id FROM materiais WHERE espaco = ? AND materia_id = ?) ORDER BY seq`, esp, esp, materiaID))
	if err != nil {
		return nil, err
	}
	out := map[string][]*Anexo{}
	for _, a := range lista {
		out[a.MaterialID] = append(out[a.MaterialID], a)
	}
	return out, nil
}

// ExcluirAnexo apaga o anexo.
func (t *Tx) ExcluirAnexo(esp, id string) error {
	return afetou(t.exec(`DELETE FROM anexos WHERE espaco = ? AND id = ?`, esp, id))
}

// ---------- salas ----------

// Sala é uma sala de apresentação.
type Sala struct {
	Token, CriadaEm, ExpiraEm string
	Encerrada                 bool
	Entradas                  int64
	ChaveHash                 string
}

func scanSala(r interface{ Scan(...any) error }) (*Sala, error) {
	s := &Sala{}
	if err := r.Scan(&s.Token, &s.CriadaEm, &s.ExpiraEm, &s.Encerrada, &s.Entradas, &s.ChaveHash); err != nil {
		return nil, naoEncontrado(err)
	}
	return s, nil
}

// InserirSala grava uma sala.
func (t *Tx) InserirSala(s *Sala) error {
	_, err := t.exec(`INSERT INTO salas (token, criada_em, expira_em, encerrada, entradas, chave_hash) VALUES (?,?,?,?,?,?)`,
		s.Token, s.CriadaEm, s.ExpiraEm, s.Encerrada, s.Entradas, s.ChaveHash)
	return err
}

// SalaPorToken busca a sala.
func (t *Tx) SalaPorToken(token string) (*Sala, error) {
	return scanSala(t.row(`SELECT token, criada_em, expira_em, encerrada, entradas, chave_hash FROM salas WHERE token = ?`, token))
}

// IncrementarEntradas soma uma entrada na sala.
func (t *Tx) IncrementarEntradas(token string) error {
	return afetou(t.exec(`UPDATE salas SET entradas = entradas + 1 WHERE token = ?`, token))
}

// MarcarEncerrada marca a sala como encerrada.
func (t *Tx) MarcarEncerrada(token string) error {
	return afetou(t.exec(`UPDATE salas SET encerrada = 1 WHERE token = ?`, token))
}

// SalasVencidasAbertas lista tokens de salas não encerradas com expira_em <= agora.
func (t *Tx) SalasVencidasAbertas(agoraISO string) ([]string, error) {
	return listaStrings(t.query(`SELECT token FROM salas WHERE encerrada = 0 AND expira_em <= ?`, agoraISO))
}

// PodarSalas apaga o registro de salas que venceram antes de limiteISO.
func (t *Tx) PodarSalas(limiteISO string) error {
	_, err := t.exec(`DELETE FROM salas WHERE encerrada = 1 AND expira_em < ?`, limiteISO)
	return err
}

// ApagarEspaco remove todos os dados de domínio do espaço (nunca o principal).
func (t *Tx) ApagarEspaco(esp string) error {
	if esp == "" {
		return nil
	}
	for _, tabela := range []string{"anexo_blobs", "anexos", "materiais", "aulas", "materias", "turma_membros", "turmas", "usuarios"} {
		if _, err := t.exec(`DELETE FROM `+tabela+` WHERE espaco = ?`, esp); err != nil {
			return err
		}
	}
	return nil
}
