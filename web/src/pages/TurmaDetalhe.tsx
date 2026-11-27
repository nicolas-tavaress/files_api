import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, FileText, GraduationCap, Pencil, SearchX, Users } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { ApiError, mensagemDeErro } from '../api/errors'
import { useAuth } from '../auth/AuthProvider'
import { PainelMateriais } from '../components/materiais/PainelMateriais'
import { AbaAulas } from '../components/turmas/AbaAulas'
import { AbaPessoas } from '../components/turmas/AbaPessoas'
import { CartaoConvite } from '../components/turmas/CartaoConvite'
import { nomesProfessores } from '../components/turmas/CartaoTurma'
import { ModalTurma } from '../components/turmas/ModalTurma'
import { Botao, CaixaErro, Carregando, Vazio, cx } from '../components/ui'

const ABAS = [
  { id: 'materiais', rotulo: 'Materiais', icone: FileText },
  { id: 'aulas', rotulo: 'Aulas', icone: CalendarDays },
  { id: 'pessoas', rotulo: 'Pessoas', icone: Users },
] as const
type IdAba = (typeof ABAS)[number]['id']

const ehAba = (v: string | null): v is IdAba => ABAS.some((a) => a.id === v)

export default function TurmaDetalhe() {
  const { turmaId = '' } = useParams()
  const { ehProfessor } = useAuth()
  const [params, setParams] = useSearchParams()
  const [editando, setEditando] = useState(false)
  const [chaveModal, setChaveModal] = useState(0)
  const refsAbas = useRef<(HTMLButtonElement | null)[]>([])

  const turma = useQuery({
    queryKey: ['turma', turmaId],
    queryFn: () => api.turmas.obter(turmaId),
    retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
  })

  const brutoAba = params.get('aba')
  const aba: IdAba = ehAba(brutoAba) ? brutoAba : 'materiais'

  function irPara(nova: IdAba, extra?: Record<string, string>) {
    // Parte da URL real: o React Router aplica navegações em transição, e teclas
    // logo após um clique veriam parâmetros desatualizados.
    setParams(() => {
      const n = new URLSearchParams(window.location.search)
      if (nova === 'materiais') n.delete('aba')
      else n.set('aba', nova)
      for (const [k, v] of Object.entries(extra ?? {})) n.set(k, v)
      return n
    })
  }

  function teclaAbas(e: KeyboardEvent<HTMLDivElement>) {
    // Parte da aba focada (não da ativa na URL) para não perder teclas rápidas antes do re-render.
    const focada = refsAbas.current.findIndex((el) => el === document.activeElement)
    const atual = focada >= 0 ? focada : ABAS.findIndex((a) => a.id === aba)
    let prox: number | null = null
    if (e.key === 'ArrowRight') prox = (atual + 1) % ABAS.length
    else if (e.key === 'ArrowLeft') prox = (atual - 1 + ABAS.length) % ABAS.length
    else if (e.key === 'Home') prox = 0
    else if (e.key === 'End') prox = ABAS.length - 1
    if (prox === null) return
    e.preventDefault()
    irPara(ABAS[prox].id)
    refsAbas.current[prox]?.focus()
  }

  if (turma.isPending) return <Carregando texto="Carregando turma…" />

  if (turma.isError) {
    if (turma.error instanceof ApiError && turma.error.status === 404) {
      return (
        <div className="py-8">
          <Vazio
            icone={<SearchX className="size-8" aria-hidden />}
            titulo="Turma não encontrada"
            descricao="Ela pode ter sido removida, ou você não faz parte desta turma."
            acao={
              <Link
                to="/turmas"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Voltar para minhas turmas
              </Link>
            }
          />
        </div>
      )
    }
    return (
      <CaixaErro>
        Não foi possível carregar a turma. {mensagemDeErro(turma.error)}{' '}
        <button type="button" className="font-medium underline" onClick={() => turma.refetch()}>
          Tentar de novo
        </button>
      </CaixaErro>
    )
  }

  const t = turma.data
  const podeEditar = ehProfessor && Boolean(t.codigoConvite)

  return (
    <>
      <nav aria-label="Trilha" className="mb-4 text-sm">
        <ol className="flex min-w-0 items-center gap-1.5 text-ink-600">
          <li className="shrink-0">
            <Link to="/turmas" className="rounded hover:text-ink-900 hover:underline">
              Minhas turmas
            </Link>
          </li>
          <li aria-hidden className="text-ink-400">
            /
          </li>
          <li className="min-w-0 truncate font-medium text-ink-900" aria-current="page">
            {t.nome}
          </li>
        </ol>
      </nav>

      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold tracking-[0.14em] break-words text-brand-600 uppercase">
            {t.disciplina}
          </p>
          <h1 className="text-2xl font-semibold break-words text-ink-900 sm:text-3xl">{t.nome}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
            <span className="rounded-md bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-900">
              Período {t.periodo}
            </span>
            <span className="inline-flex min-w-0 items-start gap-1.5">
              <GraduationCap className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <span className="min-w-0 break-words">{nomesProfessores(t)}</span>
            </span>
          </div>
        </div>
        {podeEditar && (
          <Botao
            variante="secundario"
            icone={<Pencil className="size-4" aria-hidden />}
            onClick={() => {
              setChaveModal((k) => k + 1)
              setEditando(true)
            }}
            className="self-start lg:self-auto"
          >
            Editar turma
          </Botao>
        )}
      </header>

      {podeEditar && t.codigoConvite && (
        <div className="mb-6">
          <CartaoConvite codigo={t.codigoConvite} />
        </div>
      )}

      <div className="-mx-4 mb-6 overflow-x-auto border-b border-cream-200 px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Seções da turma" className="flex gap-1" onKeyDown={teclaAbas}>
          {ABAS.map(({ id, rotulo, icone: Icone }, i) => {
            const ativa = id === aba
            return (
              <button
                key={id}
                ref={(el) => {
                  refsAbas.current[i] = el
                }}
                type="button"
                role="tab"
                id={`aba-${id}`}
                aria-selected={ativa}
                aria-controls={`painel-${id}`}
                tabIndex={ativa ? 0 : -1}
                onClick={() => irPara(id)}
                className={cx(
                  '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 focus-visible:ring-inset',
                  ativa
                    ? 'border-brand-500 text-navy-900'
                    : 'border-transparent text-ink-600 hover:border-cream-200 hover:text-ink-900',
                )}
              >
                <Icone className={cx('size-4', ativa ? 'text-brand-500' : 'text-ink-400')} aria-hidden />
                {rotulo}
                {id === 'pessoas' && (
                  <span className="rounded-full bg-cream-200/70 px-1.5 text-xs text-ink-600">
                    {t.professores.length + t.totalAlunos}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} tabIndex={-1}>
        {aba === 'materiais' && <PainelMateriais turma={t} />}
        {aba === 'aulas' && (
          <AbaAulas
            turmaId={t.id}
            podeEditar={podeEditar}
            aoAbrirAula={(aulaId) => irPara('materiais', { aula: aulaId })}
          />
        )}
        {aba === 'pessoas' && <AbaPessoas turma={t} />}
      </div>

      {podeEditar && (
        <ModalTurma key={chaveModal} aberto={editando} aoFechar={() => setEditando(false)} turma={t} />
      )}
    </>
  )
}
