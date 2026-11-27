// Dados iniciais para o espaço normal e para cada sala de apresentação.

import type { Papel, StatusMaterial, TipoMaterial } from '../types'
import { blobs } from './blobs'
import {
  agoraISO,
  hashSenha,
  novoCodigoConvite,
  novoId,
  type AnexoRow,
  type AulaRow,
  type Db,
  type MaterialRow,
  type TurmaRow,
  type UsuarioRow,
} from './store'

export const SENHA_PADRAO_SEED = 'aulahub123'
export const EMAIL_PROF_SEED = 'prof@aulahub.dev'
export const EMAIL_ALUNO_SEED = 'aluno@aulahub.dev'

export const EMAIL_DEMO: Record<Papel, string> = {
  PROFESSOR: 'professor.visitante@sala.aulahub',
  ALUNO: 'aluno.visitante@sala.aulahub',
}

/** Gera um PDF de uma página com as linhas de texto informadas (ASCII). */
export function gerarPdf(linhas: string[]): Blob {
  const limpar = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\x20-\x7e]/g, '-')
      .replace(/([\\()])/g, '\\$1')
  const texto = linhas
    .map((l, i) => `BT /F1 ${i === 0 ? 22 : 13} Tf 60 ${740 - i * (i === 0 ? 0 : 26) - (i > 0 ? 30 : 0)} Td (${limpar(l)}) Tj ET`)
    .join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' })
}

function diasAtras(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function isoDiasAtras(n: number, hora = 22): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hora, 15, 0, 0)
  return d.toISOString()
}

interface MaterialSeed {
  aula?: number
  tipo: TipoMaterial
  titulo: string
  descricao?: string
  status: StatusMaterial
  link?: string
  arquivo?: { nome: string; linhas: string[] } | { nome: string; texto: string; mime: string }
}

interface TurmaSeed {
  nome: string
  disciplina: string
  aulas: { titulo: string; descricao?: string }[]
  materiais: MaterialSeed[]
}

const TURMAS: TurmaSeed[] = [
  {
    nome: 'ADS-3A Noturno',
    disciplina: 'Banco de Dados II',
    aulas: [
      { titulo: 'Modelo relacional e chaves', descricao: 'Revisão de chaves primárias, estrangeiras e integridade.' },
      { titulo: 'Normalização — 1FN e 2FN' },
      { titulo: 'Normalização — 3ª Forma Normal', descricao: 'Revisão de 1FN e 2FN e exercícios de 3FN.' },
      { titulo: 'Índices e planos de execução' },
    ],
    materiais: [
      {
        aula: 1,
        tipo: 'SLIDE',
        titulo: 'Slides — Aula 01 — Modelo relacional',
        status: 'PUBLICADO',
        arquivo: { nome: 'aula01-modelo-relacional.pdf', linhas: ['Aula 01 - Modelo relacional', 'Chaves primarias e estrangeiras', 'Integridade referencial'] },
      },
      {
        aula: 2,
        tipo: 'ATIVIDADE',
        titulo: 'Lista de exercícios — 1FN e 2FN',
        descricao: 'Resolver os exercícios 1 a 8 antes da próxima aula.',
        status: 'PUBLICADO',
        arquivo: { nome: 'lista-normalizacao.pdf', linhas: ['Lista de exercicios', '1. Identifique as dependencias funcionais', '2. Leve a tabela para a 2FN'] },
      },
      {
        aula: 3,
        tipo: 'SLIDE',
        titulo: 'Slides — Aula 03 — 3FN',
        status: 'PUBLICADO',
        arquivo: { nome: 'aula03-3fn.pdf', linhas: ['Aula 03 - Terceira Forma Normal', 'Dependencias transitivas', 'Exemplos e exercicios'] },
      },
      {
        tipo: 'RESUMO_PROVA',
        titulo: 'Resumo para a P1',
        descricao: 'Tudo o que cai na P1: modelo relacional e normalização.',
        status: 'PUBLICADO',
        arquivo: { nome: 'resumo-p1.pdf', linhas: ['Resumo P1 - Banco de Dados II', 'Modelo relacional', 'Normalizacao ate a 3FN'] },
      },
      {
        tipo: 'LINK',
        titulo: 'Documentação oficial do PostgreSQL',
        status: 'PUBLICADO',
        link: 'https://www.postgresql.org/docs/',
      },
      {
        aula: 4,
        tipo: 'SLIDE',
        titulo: 'Slides — Aula 04 — Índices',
        descricao: 'Ainda revisando os exemplos de EXPLAIN.',
        status: 'RASCUNHO',
        arquivo: { nome: 'aula04-indices.pdf', linhas: ['Aula 04 - Indices', 'B-tree, hash e GIN', 'Lendo um EXPLAIN'] },
      },
    ],
  },
  {
    nome: 'ADS-2B Matutino',
    disciplina: 'Engenharia de Software',
    aulas: [
      { titulo: 'Requisitos funcionais e não funcionais' },
      { titulo: 'Histórias de usuário e critérios de aceite' },
      { titulo: 'Scrum na prática' },
    ],
    materiais: [
      {
        aula: 1,
        tipo: 'SLIDE',
        titulo: 'Slides — Requisitos',
        status: 'PUBLICADO',
        arquivo: { nome: 'requisitos.pdf', linhas: ['Requisitos de software', 'Funcionais x nao funcionais', 'Como escrever bons requisitos'] },
      },
      {
        aula: 2,
        tipo: 'TRABALHO',
        titulo: 'Trabalho em grupo — backlog do produto',
        descricao: 'Montar o backlog com pelo menos 10 histórias de usuário.',
        status: 'PUBLICADO',
        arquivo: { nome: 'modelo-backlog.csv', texto: 'id,historia,criterio_de_aceite,prioridade\n1,Como aluno quero ver os materiais da aula,Vejo a lista em ate 2 cliques,Alta\n', mime: 'text/csv' },
      },
      {
        aula: 3,
        tipo: 'APOSTILA',
        titulo: 'Apostila — Guia do Scrum',
        status: 'ARQUIVADO',
        arquivo: { nome: 'guia-scrum.pdf', linhas: ['Guia do Scrum', 'Papeis, eventos e artefatos'] },
      },
    ],
  },
  {
    nome: 'SI-4A Noturno',
    disciplina: 'Computação em Nuvem',
    aulas: [
      { titulo: 'Modelos de serviço: IaaS, PaaS e SaaS' },
      { titulo: 'Contêineres e Docker' },
    ],
    materiais: [
      {
        aula: 1,
        tipo: 'SLIDE',
        titulo: 'Slides — Modelos de serviço',
        status: 'PUBLICADO',
        arquivo: { nome: 'modelos-de-servico.pdf', linhas: ['Modelos de servico em nuvem', 'IaaS, PaaS e SaaS', 'Exemplos de mercado'] },
      },
      {
        aula: 2,
        tipo: 'ATIVIDADE',
        titulo: 'Laboratório — primeiro Dockerfile',
        status: 'PUBLICADO',
        arquivo: { nome: 'Dockerfile.md', texto: '# Laboratório\n\n```dockerfile\nFROM nginx:alpine\nCOPY . /usr/share/nginx/html\n```\n', mime: 'text/markdown' },
      },
    ],
  },
]

const ALUNOS_EXTRAS = ['Ana Beatriz Rocha', 'João Pedro Alves', 'Larissa Mendes', 'Rafael Nogueira', 'Camila Duarte']

/**
 * Cria o banco inicial. Em modo 'demo' os usuários são os visitantes da sala
 * (sem senha); em modo 'main' são contas de teste com senha.
 */
export async function criarSeed(modo: 'main' | 'demo'): Promise<Db> {
  const agora = agoraISO()
  const senhaHash = modo === 'main' ? await hashSenha(SENHA_PADRAO_SEED) : ''

  const professor: UsuarioRow = {
    id: novoId(),
    nome: modo === 'demo' ? 'Professor Visitante' : 'Prof. Carlos Lima',
    email: modo === 'demo' ? EMAIL_DEMO.PROFESSOR : EMAIL_PROF_SEED,
    papel: 'PROFESSOR',
    senhaHash,
  }
  const aluno: UsuarioRow = {
    id: novoId(),
    nome: modo === 'demo' ? 'Aluno Visitante' : 'Maria Souza',
    email: modo === 'demo' ? EMAIL_DEMO.ALUNO : EMAIL_ALUNO_SEED,
    papel: 'ALUNO',
    senhaHash,
  }
  const extras: UsuarioRow[] = ALUNOS_EXTRAS.map((nome) => ({
    id: novoId(),
    nome,
    email: `${nome.split(' ')[0].toLowerCase()}@exemplo.edu`,
    papel: 'ALUNO',
    senhaHash: '',
  }))

  const db: Db = { usuarios: [professor, aluno, ...extras], turmas: [], aulas: [], materiais: [], anexos: [] }
  const gravacoes: Promise<void>[] = []

  TURMAS.forEach((t, ti) => {
    const turma: TurmaRow = {
      id: novoId(),
      nome: t.nome,
      disciplina: t.disciplina,
      periodo: '2026.2',
      codigoConvite: novoCodigoConvite(),
      professorIds: [professor.id],
      alunoIds: [aluno.id, ...extras.slice(0, 3 + ti).map((e) => e.id)].slice(0, extras.length + 1),
      criadaEm: agora,
    }
    db.turmas.push(turma)

    const aulas: AulaRow[] = t.aulas.map((a, ai) => ({
      id: novoId(),
      turmaId: turma.id,
      dataAula: diasAtras((t.aulas.length - ai) * 7 - 3),
      numero: ai + 1,
      titulo: a.titulo,
      descricao: a.descricao,
    }))
    db.aulas.push(...aulas)

    t.materiais.forEach((m, mi) => {
      const aula = m.aula ? aulas[m.aula - 1] : undefined
      const diasPub = aula ? (t.aulas.length - (m.aula! - 1)) * 7 - 3 : 2
      const criado = isoDiasAtras(diasPub, 21)
      const material: MaterialRow = {
        id: novoId(),
        turmaId: turma.id,
        aulaId: aula?.id,
        tipo: m.tipo,
        titulo: m.titulo,
        descricao: m.descricao,
        linkExterno: m.link,
        status: m.status,
        publicadoEm: m.status === 'RASCUNHO' ? undefined : isoDiasAtras(diasPub, 22 + (mi % 2)),
        autorId: professor.id,
        criadoEm: criado,
        atualizadoEm: criado,
      }
      db.materiais.push(material)

      if (m.arquivo) {
        const blob =
          'linhas' in m.arquivo
            ? gerarPdf([m.arquivo.linhas[0], `${t.disciplina} - ${t.nome}`, ...m.arquivo.linhas.slice(1)])
            : new Blob([m.arquivo.texto], { type: m.arquivo.mime })
        const anexo: AnexoRow = {
          id: novoId(),
          materialId: material.id,
          nomeOriginal: m.arquivo.nome,
          mimeType: blob.type,
          tamanhoBytes: blob.size,
          enviadoEm: criado,
        }
        db.anexos.push(anexo)
        gravacoes.push(blobs.salvar(anexo.id, blob))
      }
    })
  })

  await Promise.all(gravacoes)
  return db
}
