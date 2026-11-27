// "Banco" do mock: um JSON por espaço de dados no localStorage.
// Espaço 'main' = uso normal; 'sala:<token>' = sala isolada do modo apresentação.

import type { Anexo, Aula, Material, Papel, SalaApresentacao, Sessao } from '../types'

export interface UsuarioRow {
  id: string
  nome: string
  email: string
  papel: Papel
  senhaHash: string
}

export interface TurmaRow {
  id: string
  nome: string
  disciplina: string
  periodo: string
  codigoConvite: string
  professorIds: string[]
  alunoIds: string[]
  criadaEm: string
}

export type AulaRow = Omit<Aula, 'totalMateriais'>

export type MaterialRow = Omit<Material, 'autor' | 'anexos'> & { autorId: string }

export type AnexoRow = Anexo & { materialId: string }

export interface Db {
  usuarios: UsuarioRow[]
  turmas: TurmaRow[]
  aulas: AulaRow[]
  materiais: MaterialRow[]
  anexos: AnexoRow[]
}

const PREFIXO = 'aulahub:'
const CHAVE_SESSAO = `${PREFIXO}sessao`
const CHAVE_SALAS = `${PREFIXO}salas`

function ler<T>(chave: string): T | null {
  try {
    const bruto = localStorage.getItem(chave)
    return bruto ? (JSON.parse(bruto) as T) : null
  } catch {
    return null
  }
}

function gravar(chave: string, valor: unknown) {
  localStorage.setItem(chave, JSON.stringify(valor))
}

export const store = {
  carregarDb(espaco: string): Db | null {
    return ler<Db>(`${PREFIXO}db:${espaco}`)
  },
  salvarDb(espaco: string, db: Db) {
    gravar(`${PREFIXO}db:${espaco}`, db)
  },
  apagarDb(espaco: string) {
    localStorage.removeItem(`${PREFIXO}db:${espaco}`)
  },

  sessao(): Sessao | null {
    return ler<Sessao>(CHAVE_SESSAO)
  },
  salvarSessao(s: Sessao | null) {
    if (s) gravar(CHAVE_SESSAO, s)
    else localStorage.removeItem(CHAVE_SESSAO)
  },

  salas(): SalaApresentacao[] {
    return ler<SalaApresentacao[]>(CHAVE_SALAS) ?? []
  },
  salvarSalas(salas: SalaApresentacao[]) {
    gravar(CHAVE_SALAS, salas)
  },
}

export function novoId(): string {
  return crypto.randomUUID()
}

export function agoraISO(): string {
  return new Date().toISOString()
}

/** Token longo e não adivinhável para o link da sala. */
export function novoTokenSala(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 22)
}

/** Código curto de convite de turma, sem caracteres ambíguos. */
export function novoCodigoConvite(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('')
}

export async function hashSenha(senha: string): Promise<string> {
  const dados = new TextEncoder().encode(`aulahub:${senha}`)
  const digest = await crypto.subtle.digest('SHA-256', dados)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
