// Implementação HTTP do ApiClient, falando com a API em Go (/api/v1).

import type { ApiClient } from '../client'
import { ApiError } from '../errors'
import type { CriarMaterialInput, Papel, SalaApresentacao, Sessao } from '../types'

const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`
const CHAVE_SESSAO = 'aulahub:sessao'
const CHAVE_APRESENTADOR = 'aulahub:chaves-apresentador'

// ---------- armazenamento local ----------
function lerJSON<T>(chave: string): T | null {
  try {
    const bruto = localStorage.getItem(chave)
    return bruto ? (JSON.parse(bruto) as T) : null
  } catch {
    return null
  }
}

function gravarJSON(chave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(chave)
    else localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    /* armazenamento indisponível: a sessão vive só na memória desta aba */
  }
}

let sessaoMemoria: Sessao | null = lerJSON<Sessao>(CHAVE_SESSAO)

function salvarSessao(s: Sessao | null) {
  sessaoMemoria = s
  gravarJSON(CHAVE_SESSAO, s)
}

/** Lê o `exp` do JWT (sem validar assinatura: quem valida é o servidor). */
function tokenExpirado(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()
  } catch {
    return true
  }
}

function sessaoValida(): Sessao | null {
  // Outra aba pode ter trocado a sessão.
  const salva = lerJSON<Sessao>(CHAVE_SESSAO)
  if (salva?.token !== sessaoMemoria?.token) sessaoMemoria = salva
  const s = sessaoMemoria
  if (!s) return null
  const vencida = tokenExpirado(s.token) || (s.demo && new Date(s.demo.expiraEm).getTime() <= Date.now())
  if (vencida) {
    salvarSessao(null)
    return null
  }
  return s
}

const chavesApresentador = {
  ler: (token: string) => lerJSON<Record<string, string>>(CHAVE_APRESENTADOR)?.[token],
  gravar(token: string, chave: string) {
    gravarJSON(CHAVE_APRESENTADOR, { ...(lerJSON<Record<string, string>>(CHAVE_APRESENTADOR) ?? {}), [token]: chave })
  },
  remover(token: string) {
    const todas = lerJSON<Record<string, string>>(CHAVE_APRESENTADOR) ?? {}
    delete todas[token]
    gravarJSON(CHAVE_APRESENTADOR, todas)
  },
}

// ---------- requisições ----------
interface Problema {
  title?: string
  detail?: string
  code?: string
  errors?: { field: string; message: string }[]
}

async function paraErro(res: Response): Promise<ApiError> {
  let p: Problema = {}
  try {
    p = (await res.json()) as Problema
  } catch {
    /* corpo vazio ou não-JSON */
  }
  const msg = p.detail || p.title || (res.status >= 500 ? 'O servidor está indisponível. Tente novamente.' : 'Requisição inválida.')
  return new ApiError(res.status, p.code ?? `HTTP_${res.status}`, msg, p.errors)
}

interface Opcoes {
  metodo?: string
  json?: unknown
  form?: FormData
  headers?: Record<string, string>
  publico?: boolean
  /** Não derruba a sessão local num 401 (ex.: trocar papel fora da sala). */
  manterSessao?: boolean
}

async function chamar(caminho: string, op: Opcoes = {}): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...op.headers }
  const s = op.publico ? null : sessaoValida()
  if (!op.publico) {
    if (!s) throw new ApiError(401, 'NAO_AUTENTICADO', 'Sua sessão expirou. Entre novamente.')
    headers.Authorization = `Bearer ${s.token}`
  }
  let body: BodyInit | undefined
  if (op.form) body = op.form
  else if (op.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(op.json)
  }

  let res: Response
  try {
    res = await fetch(BASE + caminho, { method: op.metodo ?? 'GET', headers, body })
  } catch {
    throw new ApiError(0, 'SEM_CONEXAO', 'Não foi possível falar com o servidor. Verifique a conexão.')
  }
  if (!res.ok) {
    const erro = await paraErro(res)
    // Token recusado (expirou, sala encerrada): limpa a sessão local.
    if (res.status === 401 && !op.publico && !op.manterSessao) salvarSessao(null)
    throw erro
  }
  return res
}

async function json<T>(caminho: string, op?: Opcoes): Promise<T> {
  const res = await chamar(caminho, op)
  return (await res.json()) as T
}

async function vazio(caminho: string, op?: Opcoes): Promise<void> {
  await chamar(caminho, op)
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ''
}

function formMaterial(input: CriarMaterialInput): FormData {
  const f = new FormData()
  f.set('tipo', input.tipo)
  f.set('titulo', input.titulo)
  if (input.aulaId) f.set('aulaId', input.aulaId)
  if (input.descricao) f.set('descricao', input.descricao)
  if (input.linkExterno) f.set('linkExterno', input.linkExterno)
  f.set('acao', input.acao ?? 'RASCUNHO')
  for (const a of input.arquivos ?? []) f.append('arquivos', a, a.name)
  return f
}

function formArquivos(arquivos: File[]): FormData {
  const f = new FormData()
  for (const a of arquivos) f.append('arquivos', a, a.name)
  return f
}

/** Extrai o nome do arquivo de Content-Disposition (filename* tem prioridade). */
function nomeDoArquivo(cd: string | null): string {
  if (!cd) return 'arquivo'
  const estrela = /filename\*=UTF-8''([^;]+)/i.exec(cd)
  if (estrela) {
    try {
      return decodeURIComponent(estrela[1])
    } catch {
      /* cai no filename simples */
    }
  }
  return /filename="?([^";]+)"?/i.exec(cd)?.[1] ?? 'arquivo'
}

const enc = encodeURIComponent

async function comSessao(promessa: Promise<Sessao>): Promise<Sessao> {
  const s = await promessa
  salvarSessao(s)
  return s
}

// ---------- cliente ----------
export function criarClienteHttp(): ApiClient {
  return {
    auth: {
      cadastrar: (input) => comSessao(json('/auth/cadastro', { metodo: 'POST', json: input, publico: true })),
      login: (email, senha) => comSessao(json('/auth/login', { metodo: 'POST', json: { email, senha }, publico: true })),
      async logout() {
        salvarSessao(null)
      },
      sessaoAtual: () => sessaoValida(),
      entrarSala: (token, papel: Papel) =>
        comSessao(json(`/salas/${enc(token)}/entrar`, { metodo: 'POST', json: { papel }, publico: true })),
      trocarPapelDemo: (papel) => comSessao(json('/auth/trocar-papel', { metodo: 'POST', json: { papel }, manterSessao: true })),
    },

    turmas: {
      listar: () => json('/turmas'),
      obter: (id) => json(`/turmas/${enc(id)}`),
      criar: (input) => json('/turmas', { metodo: 'POST', json: input }),
      atualizar: (id, input) => json(`/turmas/${enc(id)}`, { metodo: 'PUT', json: input }),
      entrarPorCodigo: (codigo) => json('/turmas/entrar', { metodo: 'POST', json: { codigo } }),
    },

    materias: {
      listar: (turmaId) => json(`/turmas/${enc(turmaId)}/materias`),
      obter: (id) => json(`/materias/${enc(id)}`),
      criar: (turmaId, input) => json(`/turmas/${enc(turmaId)}/materias`, { metodo: 'POST', json: input }),
      atualizar: (id, input) => json(`/materias/${enc(id)}`, { metodo: 'PUT', json: input }),
      excluir: (id) => vazio(`/materias/${enc(id)}`, { metodo: 'DELETE' }),
    },

    aulas: {
      listar: (materiaId) => json(`/materias/${enc(materiaId)}/aulas`),
      criar: (materiaId, input) => json(`/materias/${enc(materiaId)}/aulas`, { metodo: 'POST', json: input }),
      atualizar: (id, input) => json(`/aulas/${enc(id)}`, { metodo: 'PUT', json: input }),
      excluir: (id) => vazio(`/aulas/${enc(id)}`, { metodo: 'DELETE' }),
    },

    materiais: {
      listar: (materiaId, f = {}) =>
        json(`/materias/${enc(materiaId)}/materiais${query({ aulaId: f.aulaId, tipo: f.tipo, status: f.status, q: f.q })}`),
      obter: (id) => json(`/materiais/${enc(id)}`),
      criar: (materiaId, input) => json(`/materias/${enc(materiaId)}/materiais`, { metodo: 'POST', form: formMaterial(input) }),
      atualizar: (id, input) => json(`/materiais/${enc(id)}`, { metodo: 'PUT', json: input }),
      publicar: (id) => json(`/materiais/${enc(id)}/publicar`, { metodo: 'POST' }),
      arquivar: (id) => json(`/materiais/${enc(id)}/arquivar`, { metodo: 'POST' }),
      excluir: (id) => vazio(`/materiais/${enc(id)}`, { metodo: 'DELETE' }),
      adicionarAnexos: (id, arquivos) =>
        json(`/materiais/${enc(id)}/anexos`, { metodo: 'POST', form: formArquivos(arquivos) }),
      removerAnexo: (materialId, anexoId) =>
        json(`/materiais/${enc(materialId)}/anexos/${enc(anexoId)}`, { metodo: 'DELETE' }),
      async baixarAnexo(anexoId) {
        const res = await chamar(`/anexos/${enc(anexoId)}/download`, { headers: { Accept: '*/*' } })
        return { blob: await res.blob(), nomeOriginal: nomeDoArquivo(res.headers.get('Content-Disposition')) }
      },
    },

    busca: (q) => json(`/busca${query({ q })}`),

    salas: {
      async criar() {
        const sala = await json<SalaApresentacao & { chaveApresentador?: string }>('/salas', {
          metodo: 'POST',
          publico: true,
        })
        if (sala.chaveApresentador) chavesApresentador.gravar(sala.token, sala.chaveApresentador)
        const { chaveApresentador: _omitida, ...publica } = sala
        void _omitida
        return publica
      },
      obter: (token) => json(`/salas/${enc(token)}`, { publico: true }),
      async encerrar(token) {
        await vazio(`/salas/${enc(token)}/encerrar`, {
          metodo: 'POST',
          publico: true,
          headers: { 'X-Chave-Apresentador': chavesApresentador.ler(token) ?? '' },
        })
        chavesApresentador.remover(token)
        if (sessaoMemoria?.demo?.salaToken === token) salvarSessao(null)
      },
    },
  }
}
