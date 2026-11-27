// Implementação mock do ApiClient. Simula as regras do backend (vínculo,
// 404 sem vínculo, ciclo de vida do material) para o front já nascer correto.

import { validarArquivo, MAX_ARQUIVOS_POR_ENVIO } from '../../lib/arquivos'
import type { ApiClient } from '../client'
import { ApiError } from '../errors'
import type {
  Anexo,
  Aula,
  AulaInput,
  Material,
  MaterialInput,
  Papel,
  SalaApresentacao,
  Sessao,
  Turma,
  TurmaDetalhe,
  TurmaInput,
} from '../types'
import { TIPOS_MATERIAL } from '../types'
import { blobs } from './blobs'
import { EMAIL_DEMO, criarSeed } from './seed'
import {
  agoraISO,
  hashSenha,
  novoCodigoConvite,
  novoId,
  novoTokenSala,
  store,
  type AnexoRow,
  type Db,
  type MaterialRow,
  type TurmaRow,
  type UsuarioRow,
} from './store'

const LATENCIA_MS = 120
const DURACAO_SALA_MS = 3 * 60 * 60 * 1000

const espera = () => new Promise((r) => setTimeout(r, LATENCIA_MS))

// ---------- erros ----------
const naoEncontrado = (o = 'Recurso') => new ApiError(404, 'NAO_ENCONTRADO', `${o} não encontrado.`)
const proibido = (msg = 'Você não tem permissão para esta ação.') => new ApiError(403, 'SEM_PERMISSAO', msg)
const conflito = (msg: string) => new ApiError(409, 'CONFLITO', msg)
const invalido = (msg: string, field?: string) =>
  new ApiError(422, 'VALIDACAO', msg, field ? [{ field, message: msg }] : undefined)
const naoAutenticado = (msg = 'Sua sessão expirou. Entre novamente.') => new ApiError(401, 'NAO_AUTENTICADO', msg)

// ---------- carga do banco ----------
let seedMain: Promise<Db> | null = null

async function carregarDb(espaco: string): Promise<Db> {
  const db = store.carregarDb(espaco)
  if (db) return db
  if (espaco !== 'main') throw naoAutenticado('Esta sala de apresentação foi encerrada.')
  seedMain ??= criarSeed('main').then((novo) => {
    store.salvarDb('main', novo)
    return novo
  })
  await seedMain
  return store.carregarDb('main')!
}

const espacoDaSala = (token: string) => `sala:${token}`

function salaValida(token: string): SalaApresentacao | null {
  const sala = store.salas().find((s) => s.token === token)
  if (!sala || sala.encerrada || new Date(sala.expiraEm).getTime() <= Date.now()) return null
  return sala
}

function sessaoValida(): Sessao | null {
  const s = store.sessao()
  if (!s) return null
  if (s.demo && !salaValida(s.demo.salaToken)) {
    store.salvarSessao(null)
    return null
  }
  return s
}

interface Ctx {
  db: Db
  eu: UsuarioRow
}

/** Executa uma operação autenticada no espaço de dados da sessão atual. */
async function comSessao<T>(fn: (ctx: Ctx) => T | Promise<T>, gravar = false): Promise<T> {
  await espera()
  const s = sessaoValida()
  if (!s) throw naoAutenticado()
  const espaco = s.demo ? espacoDaSala(s.demo.salaToken) : 'main'
  const db = await carregarDb(espaco)
  const eu = db.usuarios.find((u) => u.id === s.usuario.id)
  if (!eu) {
    store.salvarSessao(null)
    throw naoAutenticado()
  }
  const resultado = await fn({ db, eu })
  if (gravar) store.salvarDb(espaco, db)
  return resultado
}

// ---------- regras de vínculo ----------
const ehProfessorDa = (t: TurmaRow, u: UsuarioRow) => t.professorIds.includes(u.id)
const temVinculo = (t: TurmaRow, u: UsuarioRow) => ehProfessorDa(t, u) || t.alunoIds.includes(u.id)

function turmaVisivel(db: Db, eu: UsuarioRow, turmaId: string): TurmaRow {
  const t = db.turmas.find((x) => x.id === turmaId)
  if (!t || !temVinculo(t, eu)) throw naoEncontrado('Turma')
  return t
}

function turmaDoProfessor(db: Db, eu: UsuarioRow, turmaId: string): TurmaRow {
  const t = turmaVisivel(db, eu, turmaId)
  if (!ehProfessorDa(t, eu)) throw proibido('Somente professores da turma podem fazer isso.')
  return t
}

function materialVisivel(db: Db, eu: UsuarioRow, materialId: string): { m: MaterialRow; t: TurmaRow } {
  const m = db.materiais.find((x) => x.id === materialId)
  if (!m) throw naoEncontrado('Material')
  const t = db.turmas.find((x) => x.id === m.turmaId)
  if (!t || !temVinculo(t, eu)) throw naoEncontrado('Material')
  if (!ehProfessorDa(t, eu) && m.status !== 'PUBLICADO') throw naoEncontrado('Material')
  return { m, t }
}

function materialDoProfessor(db: Db, eu: UsuarioRow, materialId: string): { m: MaterialRow; t: TurmaRow } {
  const r = materialVisivel(db, eu, materialId)
  if (!ehProfessorDa(r.t, eu)) throw proibido('Somente professores da turma podem alterar materiais.')
  return r
}

// ---------- mapeamentos ----------
const pessoa = (db: Db, id: string) => {
  const u = db.usuarios.find((x) => x.id === id)
  return { id, nome: u?.nome ?? 'Usuário removido' }
}

function materiaisVisiveis(db: Db, eu: UsuarioRow, t: TurmaRow): MaterialRow[] {
  const prof = ehProfessorDa(t, eu)
  return db.materiais.filter((m) => m.turmaId === t.id && (prof || m.status === 'PUBLICADO'))
}

function paraTurma(db: Db, eu: UsuarioRow, t: TurmaRow): Turma {
  return {
    id: t.id,
    nome: t.nome,
    disciplina: t.disciplina,
    periodo: t.periodo,
    codigoConvite: ehProfessorDa(t, eu) ? t.codigoConvite : undefined,
    professores: t.professorIds.map((id) => pessoa(db, id)),
    totalAlunos: t.alunoIds.length,
    totalMateriais: materiaisVisiveis(db, eu, t).length,
    criadaEm: t.criadaEm,
  }
}

function paraAnexo(a: AnexoRow): Anexo {
  return {
    id: a.id,
    nomeOriginal: a.nomeOriginal,
    mimeType: a.mimeType,
    tamanhoBytes: a.tamanhoBytes,
    enviadoEm: a.enviadoEm,
  }
}

function paraMaterial(db: Db, m: MaterialRow): Material {
  const { autorId, ...resto } = m
  return {
    ...resto,
    autor: pessoa(db, autorId),
    anexos: db.anexos.filter((a) => a.materialId === m.id).map(paraAnexo),
  }
}

// ---------- validações ----------
function validarTurma(input: TurmaInput) {
  if (input.nome.trim().length < 2) throw invalido('Informe o nome da turma.', 'nome')
  if (input.disciplina.trim().length < 2) throw invalido('Informe a disciplina.', 'disciplina')
  if (!/^\d{4}\.[12]$/.test(input.periodo.trim())) throw invalido('Período no formato 2026.2.', 'periodo')
}

function validarAula(input: AulaInput) {
  const titulo = input.titulo.trim()
  if (titulo.length < 3 || titulo.length > 200) throw invalido('O título deve ter de 3 a 200 caracteres.', 'titulo')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dataAula)) throw invalido('Informe a data da aula.', 'dataAula')
  if (!Number.isInteger(input.numero) || input.numero < 1) throw invalido('Número da aula inválido.', 'numero')
}

function validarMaterial(db: Db, turmaId: string, input: MaterialInput) {
  const titulo = input.titulo.trim()
  if (titulo.length < 3 || titulo.length > 200) throw invalido('O título deve ter de 3 a 200 caracteres.', 'titulo')
  if (!TIPOS_MATERIAL.includes(input.tipo)) throw invalido('Tipo de material inválido.', 'tipo')
  if ((input.descricao ?? '').length > 5000) throw invalido('A descrição pode ter até 5.000 caracteres.', 'descricao')
  if (input.tipo === 'LINK' && !input.linkExterno) throw invalido('Informe o link.', 'linkExterno')
  if (input.linkExterno) {
    let url: URL | null = null
    try {
      url = new URL(input.linkExterno)
    } catch {
      /* inválido */
    }
    if (!url || url.protocol !== 'https:') throw invalido('O link precisa começar com https://', 'linkExterno')
  }
  if (input.aulaId && !db.aulas.some((a) => a.id === input.aulaId && a.turmaId === turmaId)) {
    throw invalido('Aula não pertence a esta turma.', 'aulaId')
  }
}

function validarArquivos(arquivos: File[]) {
  if (arquivos.length > MAX_ARQUIVOS_POR_ENVIO) {
    throw invalido(`Envie no máximo ${MAX_ARQUIVOS_POR_ENVIO} arquivos por vez.`, 'arquivos')
  }
  for (const f of arquivos) {
    const erro = validarArquivo(f)
    if (erro) throw invalido(erro, 'arquivos')
  }
}

async function gravarAnexos(db: Db, materialId: string, arquivos: File[]) {
  for (const f of arquivos) {
    const anexo: AnexoRow = {
      id: novoId(),
      materialId,
      nomeOriginal: f.name,
      mimeType: f.type || 'application/octet-stream',
      tamanhoBytes: f.size,
      enviadoEm: agoraISO(),
    }
    await blobs.salvar(anexo.id, f)
    db.anexos.push(anexo)
  }
}

function podePublicar(db: Db, m: MaterialRow) {
  const temAnexo = db.anexos.some((a) => a.materialId === m.id)
  if (!temAnexo && !m.linkExterno) {
    throw invalido('Para publicar, adicione pelo menos um arquivo ou um link.')
  }
}

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

// ---------- sessão ----------
function novaSessao(u: UsuarioRow, demo?: Sessao['demo']): Sessao {
  const s: Sessao = {
    token: novoTokenSala() + novoTokenSala(),
    usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel },
    demo,
  }
  store.salvarSessao(s)
  return s
}

async function entrarComoVisitante(token: string, papel: Papel): Promise<Sessao> {
  const sala = salaValida(token)
  if (!sala) throw naoEncontrado('Sala de apresentação')
  const db = store.carregarDb(espacoDaSala(token))
  if (!db) throw naoEncontrado('Sala de apresentação')
  const u = db.usuarios.find((x) => x.email === EMAIL_DEMO[papel])
  if (!u) throw naoEncontrado('Visitante')
  return novaSessao(u, { salaToken: token, expiraEm: sala.expiraEm })
}

async function limparSala(token: string) {
  const db = store.carregarDb(espacoDaSala(token))
  if (db) await blobs.removerVarios(db.anexos.map((a) => a.id)).catch(() => undefined)
  store.apagarDb(espacoDaSala(token))
}

/** Apaga dados de salas vencidas para não acumular lixo no navegador. */
async function limparSalasVencidas() {
  const salas = store.salas()
  const agora = Date.now()
  for (const s of salas) {
    if (!s.encerrada && new Date(s.expiraEm).getTime() <= agora) {
      s.encerrada = true
      await limparSala(s.token)
    }
  }
  store.salvarSalas(salas.filter((s) => agora - new Date(s.expiraEm).getTime() < 7 * 24 * 3600 * 1000))
}

// ---------- cliente ----------
export function criarClienteMock(): ApiClient {
  return {
    auth: {
      async cadastrar(input) {
        await espera()
        const db = await carregarDb('main')
        const nome = input.nome.trim()
        const email = input.email.trim().toLowerCase()
        if (nome.length < 3) throw invalido('Informe seu nome completo.', 'nome')
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalido('Email inválido.', 'email')
        if (input.senha.length < 6) throw invalido('A senha precisa ter pelo menos 6 caracteres.', 'senha')
        if (input.papel !== 'PROFESSOR' && input.papel !== 'ALUNO') throw invalido('Escolha um perfil.', 'papel')
        if (db.usuarios.some((u) => u.email === email)) throw conflito('Já existe uma conta com este email.')
        const u: UsuarioRow = { id: novoId(), nome, email, papel: input.papel, senhaHash: await hashSenha(input.senha) }
        db.usuarios.push(u)
        store.salvarDb('main', db)
        return novaSessao(u)
      },

      async login(email, senha) {
        await espera()
        const db = await carregarDb('main')
        const u = db.usuarios.find((x) => x.email === email.trim().toLowerCase())
        if (!u || !u.senhaHash || u.senhaHash !== (await hashSenha(senha))) {
          throw new ApiError(401, 'CREDENCIAIS_INVALIDAS', 'Email ou senha incorretos.')
        }
        return novaSessao(u)
      },

      async logout() {
        store.salvarSessao(null)
      },

      sessaoAtual: () => sessaoValida(),

      async entrarSala(token, papel) {
        await espera()
        const sessao = await entrarComoVisitante(token, papel)
        const salas = store.salas()
        const sala = salas.find((s) => s.token === token)
        if (sala) {
          sala.entradas += 1
          store.salvarSalas(salas)
        }
        return sessao
      },

      async trocarPapelDemo(papel) {
        await espera()
        const s = sessaoValida()
        if (!s?.demo) throw naoAutenticado('Disponível apenas no modo apresentação.')
        return entrarComoVisitante(s.demo.salaToken, papel)
      },
    },

    turmas: {
      listar: () =>
        comSessao(({ db, eu }) =>
          db.turmas
            .filter((t) => temVinculo(t, eu))
            .map((t) => paraTurma(db, eu, t))
            .sort((a, b) => a.nome.localeCompare(b.nome)),
        ),

      obter: (id) =>
        comSessao(({ db, eu }) => {
          const t = turmaVisivel(db, eu, id)
          const detalhe: TurmaDetalhe = paraTurma(db, eu, t)
          if (ehProfessorDa(t, eu)) detalhe.alunos = t.alunoIds.map((a) => pessoa(db, a))
          return detalhe
        }),

      criar: (input) =>
        comSessao(({ db, eu }) => {
          if (eu.papel !== 'PROFESSOR') throw proibido('Somente professores criam turmas.')
          validarTurma(input)
          const t: TurmaRow = {
            id: novoId(),
            nome: input.nome.trim(),
            disciplina: input.disciplina.trim(),
            periodo: input.periodo.trim(),
            codigoConvite: novoCodigoConvite(),
            professorIds: [eu.id],
            alunoIds: [],
            criadaEm: agoraISO(),
          }
          db.turmas.push(t)
          return paraTurma(db, eu, t)
        }, true),

      atualizar: (id, input) =>
        comSessao(({ db, eu }) => {
          const t = turmaDoProfessor(db, eu, id)
          validarTurma(input)
          t.nome = input.nome.trim()
          t.disciplina = input.disciplina.trim()
          t.periodo = input.periodo.trim()
          return paraTurma(db, eu, t)
        }, true),

      entrarPorCodigo: (codigo) =>
        comSessao(({ db, eu }) => {
          if (eu.papel !== 'ALUNO') throw proibido('Somente alunos entram em turmas por código.')
          const c = codigo.trim().toUpperCase()
          const t = db.turmas.find((x) => x.codigoConvite === c)
          if (!t) throw naoEncontrado('Turma com este código')
          if (!t.alunoIds.includes(eu.id)) t.alunoIds.push(eu.id)
          return paraTurma(db, eu, t)
        }, true),
    },

    aulas: {
      listar: (turmaId) =>
        comSessao(({ db, eu }) => {
          const t = turmaVisivel(db, eu, turmaId)
          const visiveis = materiaisVisiveis(db, eu, t)
          return db.aulas
            .filter((a) => a.turmaId === t.id)
            .map<Aula>((a) => ({ ...a, totalMateriais: visiveis.filter((m) => m.aulaId === a.id).length }))
            .sort((a, b) => a.numero - b.numero)
        }),

      criar: (turmaId, input) =>
        comSessao(({ db, eu }) => {
          const t = turmaDoProfessor(db, eu, turmaId)
          validarAula(input)
          if (db.aulas.some((a) => a.turmaId === t.id && a.numero === input.numero)) {
            throw conflito(`Já existe a aula ${input.numero} nesta turma.`)
          }
          const a = {
            id: novoId(),
            turmaId: t.id,
            dataAula: input.dataAula,
            numero: input.numero,
            titulo: input.titulo.trim(),
            descricao: input.descricao?.trim() || undefined,
          }
          db.aulas.push(a)
          return { ...a, totalMateriais: 0 }
        }, true),

      atualizar: (id, input) =>
        comSessao(({ db, eu }) => {
          const a = db.aulas.find((x) => x.id === id)
          if (!a) throw naoEncontrado('Aula')
          const t = turmaDoProfessor(db, eu, a.turmaId)
          validarAula(input)
          if (db.aulas.some((x) => x.turmaId === t.id && x.numero === input.numero && x.id !== id)) {
            throw conflito(`Já existe a aula ${input.numero} nesta turma.`)
          }
          Object.assign(a, {
            dataAula: input.dataAula,
            numero: input.numero,
            titulo: input.titulo.trim(),
            descricao: input.descricao?.trim() || undefined,
          })
          return { ...a, totalMateriais: materiaisVisiveis(db, eu, t).filter((m) => m.aulaId === a.id).length }
        }, true),

      excluir: (id) =>
        comSessao(({ db, eu }) => {
          const a = db.aulas.find((x) => x.id === id)
          if (!a) throw naoEncontrado('Aula')
          turmaDoProfessor(db, eu, a.turmaId)
          if (db.materiais.some((m) => m.aulaId === id && m.status === 'PUBLICADO')) {
            throw conflito('Esta aula tem materiais publicados. Arquive-os antes de excluir a aula.')
          }
          db.materiais.forEach((m) => {
            if (m.aulaId === id) m.aulaId = undefined
          })
          db.aulas = db.aulas.filter((x) => x.id !== id)
        }, true),
    },

    materiais: {
      listar: (turmaId, filtros = {}) =>
        comSessao(({ db, eu }) => {
          const t = turmaVisivel(db, eu, turmaId)
          const q = filtros.q ? normalizar(filtros.q.trim()) : ''
          return materiaisVisiveis(db, eu, t)
            .filter((m) => !filtros.aulaId || m.aulaId === filtros.aulaId)
            .filter((m) => !filtros.tipo || m.tipo === filtros.tipo)
            .filter((m) => !filtros.status || m.status === filtros.status)
            .filter((m) => {
              if (!q) return true
              const nomes = db.anexos.filter((a) => a.materialId === m.id).map((a) => a.nomeOriginal)
              return normalizar([m.titulo, m.descricao ?? '', ...nomes].join(' ')).includes(q)
            })
            .sort((a, b) => (b.publicadoEm ?? b.atualizadoEm).localeCompare(a.publicadoEm ?? a.atualizadoEm))
            .map((m) => paraMaterial(db, m))
        }),

      obter: (id) => comSessao(({ db, eu }) => paraMaterial(db, materialVisivel(db, eu, id).m)),

      criar: (turmaId, input) =>
        comSessao(async ({ db, eu }) => {
          const t = turmaDoProfessor(db, eu, turmaId)
          validarMaterial(db, t.id, input)
          const arquivos = input.arquivos ?? []
          validarArquivos(arquivos)
          const agora = agoraISO()
          const m: MaterialRow = {
            id: novoId(),
            turmaId: t.id,
            aulaId: input.aulaId || undefined,
            tipo: input.tipo,
            titulo: input.titulo.trim(),
            descricao: input.descricao?.trim() || undefined,
            linkExterno: input.linkExterno?.trim() || undefined,
            status: 'RASCUNHO',
            autorId: eu.id,
            criadoEm: agora,
            atualizadoEm: agora,
          }
          if (input.acao === 'PUBLICAR' && arquivos.length === 0 && !m.linkExterno) {
            throw invalido('Para publicar, adicione pelo menos um arquivo ou um link.')
          }
          await gravarAnexos(db, m.id, arquivos)
          if (input.acao === 'PUBLICAR') {
            m.status = 'PUBLICADO'
            m.publicadoEm = agora
          }
          db.materiais.push(m)
          return paraMaterial(db, m)
        }, true),

      atualizar: (id, input) =>
        comSessao(({ db, eu }) => {
          const { m, t } = materialDoProfessor(db, eu, id)
          validarMaterial(db, t.id, input)
          const link = input.linkExterno?.trim() || undefined
          if (m.status === 'PUBLICADO' && !link && !db.anexos.some((a) => a.materialId === m.id)) {
            throw invalido('Material publicado precisa de um arquivo ou link.', 'linkExterno')
          }
          Object.assign(m, {
            aulaId: input.aulaId || undefined,
            tipo: input.tipo,
            titulo: input.titulo.trim(),
            descricao: input.descricao?.trim() || undefined,
            linkExterno: link,
            atualizadoEm: agoraISO(),
          })
          return paraMaterial(db, m)
        }, true),

      publicar: (id) =>
        comSessao(({ db, eu }) => {
          const { m } = materialDoProfessor(db, eu, id)
          if (m.status === 'PUBLICADO') throw conflito('Este material já está publicado.')
          podePublicar(db, m)
          m.status = 'PUBLICADO'
          m.publicadoEm = agoraISO()
          m.atualizadoEm = m.publicadoEm
          return paraMaterial(db, m)
        }, true),

      arquivar: (id) =>
        comSessao(({ db, eu }) => {
          const { m } = materialDoProfessor(db, eu, id)
          if (m.status !== 'PUBLICADO') throw conflito('Só é possível arquivar materiais publicados.')
          m.status = 'ARQUIVADO'
          m.atualizadoEm = agoraISO()
          return paraMaterial(db, m)
        }, true),

      excluir: (id) =>
        comSessao(async ({ db, eu }) => {
          const { m } = materialDoProfessor(db, eu, id)
          if (m.status === 'PUBLICADO') throw conflito('Arquive o material antes de excluí-lo.')
          const anexos = db.anexos.filter((a) => a.materialId === m.id)
          await blobs.removerVarios(anexos.map((a) => a.id))
          db.anexos = db.anexos.filter((a) => a.materialId !== m.id)
          db.materiais = db.materiais.filter((x) => x.id !== m.id)
        }, true),

      adicionarAnexos: (id, arquivos) =>
        comSessao(async ({ db, eu }) => {
          const { m } = materialDoProfessor(db, eu, id)
          if (arquivos.length === 0) throw invalido('Selecione pelo menos um arquivo.', 'arquivos')
          validarArquivos(arquivos)
          await gravarAnexos(db, m.id, arquivos)
          m.atualizadoEm = agoraISO()
          return paraMaterial(db, m)
        }, true),

      removerAnexo: (materialId, anexoId) =>
        comSessao(async ({ db, eu }) => {
          const { m } = materialDoProfessor(db, eu, materialId)
          const anexo = db.anexos.find((a) => a.id === anexoId && a.materialId === m.id)
          if (!anexo) throw naoEncontrado('Arquivo')
          const restantes = db.anexos.filter((a) => a.materialId === m.id && a.id !== anexoId)
          if (m.status === 'PUBLICADO' && restantes.length === 0 && !m.linkExterno) {
            throw invalido('Material publicado precisa de pelo menos um arquivo ou link. Arquive-o antes.')
          }
          await blobs.remover(anexoId)
          db.anexos = db.anexos.filter((a) => a.id !== anexoId)
          m.atualizadoEm = agoraISO()
          return paraMaterial(db, m)
        }, true),

      baixarAnexo: (anexoId) =>
        comSessao(async ({ db, eu }) => {
          const anexo = db.anexos.find((a) => a.id === anexoId)
          if (!anexo) throw naoEncontrado('Arquivo')
          materialVisivel(db, eu, anexo.materialId)
          const blob = await blobs.ler(anexoId)
          if (!blob) throw naoEncontrado('Arquivo')
          return { blob, nomeOriginal: anexo.nomeOriginal }
        }),
    },

    salas: {
      async criar() {
        await espera()
        await limparSalasVencidas()
        const agora = new Date()
        const sala: SalaApresentacao = {
          token: novoTokenSala(),
          criadaEm: agora.toISOString(),
          expiraEm: new Date(agora.getTime() + DURACAO_SALA_MS).toISOString(),
          encerrada: false,
          entradas: 0,
        }
        store.salvarDb(espacoDaSala(sala.token), await criarSeed('demo'))
        store.salvarSalas([...store.salas(), sala])
        return sala
      },

      async obter(token) {
        await espera()
        const sala = store.salas().find((s) => s.token === token)
        if (!sala) throw naoEncontrado('Sala de apresentação')
        const vencida = new Date(sala.expiraEm).getTime() <= Date.now()
        return { ...sala, encerrada: sala.encerrada || vencida }
      },

      async encerrar(token) {
        await espera()
        const salas = store.salas()
        const sala = salas.find((s) => s.token === token)
        if (!sala) throw naoEncontrado('Sala de apresentação')
        sala.encerrada = true
        store.salvarSalas(salas)
        await limparSala(token)
        if (store.sessao()?.demo?.salaToken === token) store.salvarSessao(null)
      },
    },
  }
}
