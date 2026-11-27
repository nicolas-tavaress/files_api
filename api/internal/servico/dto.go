package servico

// Tipos do contrato JSON (espelham web/src/api/types.ts).

const (
	Professor = "PROFESSOR"
	Aluno     = "ALUNO"

	Rascunho  = "RASCUNHO"
	Publicado = "PUBLICADO"
	Arquivado = "ARQUIVADO"
)

// TiposMaterial são os tipos aceitos de material.
var TiposMaterial = []string{"SLIDE", "ATIVIDADE", "TRABALHO", "RESUMO_PROVA", "APOSTILA", "LINK", "OUTRO"}

type Usuario struct {
	ID    string `json:"id"`
	Nome  string `json:"nome"`
	Email string `json:"email"`
	Papel string `json:"papel"`
}

type SessaoDemo struct {
	SalaToken string `json:"salaToken"`
	ExpiraEm  string `json:"expiraEm"`
}

type Sessao struct {
	Token   string      `json:"token"`
	Usuario Usuario     `json:"usuario"`
	Demo    *SessaoDemo `json:"demo,omitempty"`
}

type CadastroInput struct {
	Nome  string `json:"nome"`
	Email string `json:"email"`
	Senha string `json:"senha"`
	Papel string `json:"papel"`
}

type PessoaResumo struct {
	ID   string `json:"id"`
	Nome string `json:"nome"`
}

// Turma serve para Turma e TurmaDetalhe (Alunos só no detalhe, para professores).
type Turma struct {
	ID             string          `json:"id"`
	Nome           string          `json:"nome"`
	Periodo        string          `json:"periodo"`
	CodigoConvite  string          `json:"codigoConvite,omitempty"`
	Professores    []PessoaResumo  `json:"professores"`
	TotalAlunos    int             `json:"totalAlunos"`
	TotalMaterias  int             `json:"totalMaterias"`
	TotalMateriais int             `json:"totalMateriais"`
	CriadaEm       string          `json:"criadaEm"`
	Alunos         *[]PessoaResumo `json:"alunos,omitempty"`
}

type TurmaInput struct {
	Nome    string `json:"nome"`
	Periodo string `json:"periodo"`
}

// TurmaResumo é a turma embutida em MateriaDetalhe.
type TurmaResumo struct {
	ID      string `json:"id"`
	Nome    string `json:"nome"`
	Periodo string `json:"periodo"`
}

// Materia serve para Materia e MateriaDetalhe (Turma só no detalhe).
type Materia struct {
	ID             string       `json:"id"`
	TurmaID        string       `json:"turmaId"`
	Nome           string       `json:"nome"`
	Descricao      string       `json:"descricao,omitempty"`
	TotalAulas     int          `json:"totalAulas"`
	TotalMateriais int          `json:"totalMateriais"`
	CriadaEm       string       `json:"criadaEm"`
	Turma          *TurmaResumo `json:"turma,omitempty"`
}

type MateriaInput struct {
	Nome      string `json:"nome"`
	Descricao string `json:"descricao"`
}

type Aula struct {
	ID             string `json:"id"`
	TurmaID        string `json:"turmaId"`
	MateriaID      string `json:"materiaId"`
	DataAula       string `json:"dataAula"`
	Numero         int64  `json:"numero"`
	Titulo         string `json:"titulo"`
	Descricao      string `json:"descricao,omitempty"`
	TotalMateriais int    `json:"totalMateriais"`
}

// AulaInput.Numero é `any` para reproduzir Number.isInteger do mock.
type AulaInput struct {
	DataAula  string `json:"dataAula"`
	Numero    any    `json:"numero"`
	Titulo    string `json:"titulo"`
	Descricao string `json:"descricao"`
}

type Anexo struct {
	ID           string `json:"id"`
	NomeOriginal string `json:"nomeOriginal"`
	MimeType     string `json:"mimeType"`
	TamanhoBytes int64  `json:"tamanhoBytes"`
	EnviadoEm    string `json:"enviadoEm"`
}

type Material struct {
	ID           string       `json:"id"`
	TurmaID      string       `json:"turmaId"`
	MateriaID    string       `json:"materiaId"`
	AulaID       string       `json:"aulaId,omitempty"`
	Tipo         string       `json:"tipo"`
	Titulo       string       `json:"titulo"`
	Descricao    string       `json:"descricao,omitempty"`
	LinkExterno  string       `json:"linkExterno,omitempty"`
	Status       string       `json:"status"`
	PublicadoEm  string       `json:"publicadoEm,omitempty"`
	Autor        PessoaResumo `json:"autor"`
	Anexos       []Anexo      `json:"anexos"`
	CriadoEm     string       `json:"criadoEm"`
	AtualizadoEm string       `json:"atualizadoEm"`
}

type MaterialInput struct {
	AulaID      string `json:"aulaId"`
	Tipo        string `json:"tipo"`
	Titulo      string `json:"titulo"`
	Descricao   string `json:"descricao"`
	LinkExterno string `json:"linkExterno"`
}

type FiltrosMaterial struct {
	AulaID, Tipo, Status, Q string
}

type SalaApresentacao struct {
	Token     string `json:"token"`
	CriadaEm  string `json:"criadaEm"`
	ExpiraEm  string `json:"expiraEm"`
	Encerrada bool   `json:"encerrada"`
	Entradas  int64  `json:"entradas"`
}

// SalaCriada é a resposta de POST /salas: inclui a chave, que só aparece aqui.
type SalaCriada struct {
	SalaApresentacao
	ChaveApresentador string `json:"chaveApresentador"`
}
