// Contrato de dados do AulaHub.
// O backend em Go deve devolver exatamente estes formatos (JSON camelCase,
// datas em ISO 8601). Este arquivo é a fonte da verdade do contrato.

export type Papel = 'PROFESSOR' | 'ALUNO'

export interface Usuario {
  id: string
  nome: string
  email: string
  papel: Papel
}

/** Informações da sala de apresentação quando a sessão é de demonstração. */
export interface SessaoDemo {
  salaToken: string
  expiraEm: string
}

export interface Sessao {
  token: string
  usuario: Usuario
  /** Presente apenas em sessões abertas por link/QR do modo apresentação. */
  demo?: SessaoDemo
}

export interface CadastroInput {
  nome: string
  email: string
  senha: string
  papel: Papel
}

export interface PessoaResumo {
  id: string
  nome: string
}

export interface Turma {
  id: string
  nome: string
  periodo: string
  /** Código que o aluno digita para entrar na turma. Só vem para professores da turma. */
  codigoConvite?: string
  professores: PessoaResumo[]
  totalAlunos: number
  totalMaterias: number
  totalMateriais: number
  criadaEm: string
}

export interface TurmaDetalhe extends Turma {
  /** Lista nominal de alunos. Só vem para professores da turma. */
  alunos?: PessoaResumo[]
}

export interface TurmaInput {
  nome: string
  periodo: string
}

/** Matéria de uma turma: agrupa aulas e materiais. Professores da turma gerenciam. */
export interface Materia {
  id: string
  turmaId: string
  nome: string
  descricao?: string
  totalAulas: number
  /** Só os materiais visíveis para quem pede (aluno: publicados). */
  totalMateriais: number
  criadaEm: string
}

export interface MateriaDetalhe extends Materia {
  turma: { id: string; nome: string; periodo: string }
}

export interface MateriaInput {
  nome: string
  descricao?: string
}

export interface Aula {
  id: string
  turmaId: string
  materiaId: string
  /** Data no formato AAAA-MM-DD. */
  dataAula: string
  numero: number
  titulo: string
  descricao?: string
  totalMateriais: number
}

export interface AulaInput {
  dataAula: string
  numero: number
  titulo: string
  descricao?: string
}

export const TIPOS_MATERIAL = [
  'SLIDE',
  'ATIVIDADE',
  'TRABALHO',
  'RESUMO_PROVA',
  'APOSTILA',
  'LINK',
  'OUTRO',
] as const
export type TipoMaterial = (typeof TIPOS_MATERIAL)[number]

export const STATUS_MATERIAL = ['RASCUNHO', 'PUBLICADO', 'ARQUIVADO'] as const
export type StatusMaterial = (typeof STATUS_MATERIAL)[number]

export interface Anexo {
  id: string
  nomeOriginal: string
  mimeType: string
  tamanhoBytes: number
  enviadoEm: string
}

export interface Material {
  id: string
  turmaId: string
  materiaId: string
  aulaId?: string
  tipo: TipoMaterial
  titulo: string
  descricao?: string
  /** Obrigatório quando tipo = LINK. Apenas https. */
  linkExterno?: string
  status: StatusMaterial
  publicadoEm?: string
  autor: PessoaResumo
  anexos: Anexo[]
  criadoEm: string
  atualizadoEm: string
}

export interface MaterialInput {
  aulaId?: string
  tipo: TipoMaterial
  titulo: string
  descricao?: string
  linkExterno?: string
}

export interface CriarMaterialInput extends MaterialInput {
  /** RASCUNHO (padrão) ou PUBLICAR imediatamente. */
  acao?: 'RASCUNHO' | 'PUBLICAR'
  arquivos?: File[]
}

export interface FiltrosMaterial {
  aulaId?: string
  tipo?: TipoMaterial
  status?: StatusMaterial
  q?: string
}

export interface SalaApresentacao {
  token: string
  criadaEm: string
  expiraEm: string
  encerrada: boolean
  /** Quantas pessoas entraram pelo link/QR. */
  entradas: number
}

export interface DownloadAnexo {
  blob: Blob
  nomeOriginal: string
}

export type TipoResultadoBusca = 'TURMA' | 'MATERIA' | 'MATERIAL'

/** Resultado da busca global (GET /busca?q=). Só o que a pessoa pode ver. */
export interface ResultadoBusca {
  tipo: TipoResultadoBusca
  id: string
  titulo: string
  /** Onde está, para exibir: "ADS-3A Noturno" (matéria) ou "ADS-3A Noturno › Banco de Dados II" (material). */
  caminho: string
  /** Só em MATERIAL: tipo do material, para o ícone. */
  tipoMaterial?: TipoMaterial
  /** Só em MATERIAL visto por professor: status (aluno só recebe PUBLICADO). */
  status?: StatusMaterial
}
