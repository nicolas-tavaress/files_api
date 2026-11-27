import { useQuery } from '@tanstack/react-query'
import { BookOpen, GraduationCap, Loader2, Search, SearchX } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { mensagemDeErro } from '../api/errors'
import type { ResultadoBusca, TipoResultadoBusca } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { ROTULO_STATUS } from '../lib/formatos'
import { COR_STATUS } from './materiais/cache'
import { IconeArquivo } from './materiais/IconeArquivo'
import { Selo, cx } from './ui'

const MINIMO = 2

const GRUPOS: { tipo: TipoResultadoBusca; rotulo: string }[] = [
  { tipo: 'TURMA', rotulo: 'Turmas' },
  { tipo: 'MATERIA', rotulo: 'Matérias' },
  { tipo: 'MATERIAL', rotulo: 'Materiais' },
]

const ROTA: Record<TipoResultadoBusca, string> = {
  TURMA: '/turmas/',
  MATERIA: '/materias/',
  MATERIAL: '/materiais/',
}

/** Sem acento e minúsculo, guardando de qual caractere original veio cada um. */
function normalizarComMapa(texto: string): [string, number[]] {
  let saida = ''
  const mapa: number[] = []
  for (let i = 0; i < texto.length; i++) {
    const n = texto[i].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    for (let j = 0; j < n.length; j++) {
      saida += n[j]
      mapa.push(i)
    }
  }
  return [saida, mapa]
}

/** Destaca as ocorrências do termo (ignorando acento e caixa). */
function Destaque({ texto, termo }: { texto: string; termo: string }) {
  const [alvo] = normalizarComMapa(termo.trim())
  if (!alvo) return <>{texto}</>
  const [norm, mapa] = normalizarComMapa(texto)
  const partes: ReactNode[] = []
  let ultimo = 0
  let i = norm.indexOf(alvo)
  while (i !== -1) {
    const ini = mapa[i]
    const fim = mapa[i + alvo.length - 1] + 1
    if (ini > ultimo) partes.push(texto.slice(ultimo, ini))
    partes.push(
      <mark key={ini} className="rounded-sm bg-brand-100 px-0.5 text-ink-900">
        {texto.slice(ini, fim)}
      </mark>,
    )
    ultimo = fim
    i = norm.indexOf(alvo, i + alvo.length)
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo))
  return <>{partes}</>
}

function IconeResultado({ r }: { r: ResultadoBusca }) {
  if (r.tipo === 'MATERIAL') return <IconeArquivo tipo={r.tipoMaterial} tamanho="sm" />
  const Icone = r.tipo === 'TURMA' ? GraduationCap : BookOpen
  return (
    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy-100 text-navy-900">
      <Icone className="size-4" />
    </span>
  )
}

function Conteudo({ aoFechar }: { aoFechar: () => void }) {
  const { ehProfessor } = useAuth()
  const navegar = useNavigate()
  const id = useId()
  const idLista = `${id}-lista`
  const [texto, setTexto] = useState('')
  const [termo, setTermo] = useState('')
  const [ativo, setAtivo] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setTermo(texto.trim()), 200)
    return () => clearTimeout(t)
  }, [texto])

  const busca = useQuery({
    queryKey: ['busca', termo],
    queryFn: () => api.busca(termo),
    enabled: termo.length >= MINIMO,
    retry: false,
    staleTime: 15_000,
    // Mantém os resultados anteriores enquanto o novo termo carrega (sem piscar).
    placeholderData: (anterior) => anterior,
  })

  const curto = termo.length < MINIMO
  const resultados = useMemo(() => (curto ? [] : (busca.data ?? [])), [curto, busca.data])
  // Na ordem em que aparecem na tela (por grupo), para ↑↓ seguirem o visual.
  const ordenados = useMemo(
    () => GRUPOS.flatMap((g) => resultados.filter((r) => r.tipo === g.tipo)),
    [resultados],
  )

  // Novos resultados: volta ao primeiro.
  const [listaVista, setListaVista] = useState(ordenados)
  if (listaVista !== ordenados) {
    setListaVista(ordenados)
    setAtivo(0)
  }

  const idOpcao = (i: number) => `${id}-op-${i}`
  const temAtivo = ordenados.length > 0 && ativo < ordenados.length

  const idAtivo = temAtivo ? idOpcao(ativo) : undefined
  useEffect(() => {
    if (idAtivo) document.getElementById(idAtivo)?.scrollIntoView({ block: 'nearest' })
  }, [idAtivo])

  function abrir(r: ResultadoBusca) {
    aoFechar()
    navegar(ROTA[r.tipo] + r.id)
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    const n = ordenados.length
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault()
      setAtivo((a) => (a + 1) % n)
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault()
      setAtivo((a) => (a - 1 + n) % n)
    } else if (e.key === 'Home' && n && e.ctrlKey) {
      e.preventDefault()
      setAtivo(0)
    } else if (e.key === 'End' && n && e.ctrlKey) {
      e.preventDefault()
      setAtivo(n - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (temAtivo) abrir(ordenados[ativo])
    }
  }

  const carregando = !curto && (busca.isPending || (busca.isPlaceholderData && busca.isFetching))

  let estado: ReactNode = null
  if (texto.trim().length < MINIMO) {
    estado = <p className="px-5 py-8 text-center text-sm text-ink-600">Digite ao menos 2 letras para buscar turmas, matérias e materiais.</p>
  } else if (busca.isError && !busca.isPlaceholderData) {
    estado = (
      <p className="px-5 py-8 text-center text-sm text-red-700" role="alert">
        Não foi possível buscar agora. {mensagemDeErro(busca.error)}
      </p>
    )
  } else if (curto || (busca.isPending && !busca.data)) {
    estado = (
      <p className="flex items-center justify-center gap-2 px-5 py-8 text-sm text-ink-600">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Buscando…
      </p>
    )
  } else if (ordenados.length === 0 && !carregando) {
    estado = (
      <div className="flex flex-col items-center gap-2 px-5 py-8 text-center text-sm text-ink-600">
        <SearchX className="size-6 text-ink-400" aria-hidden />
        <p>
          Nenhum resultado para <strong className="font-semibold text-ink-900">“{termo}”</strong>.
        </p>
      </div>
    )
  }

  const anuncio =
    texto.trim().length < MINIMO || curto
      ? ''
      : busca.isError
        ? 'Erro na busca'
        : carregando
          ? 'Buscando'
          : ordenados.length === 0
            ? 'Nenhum resultado'
            : `${ordenados.length} ${ordenados.length === 1 ? 'resultado' : 'resultados'}`

  const comIndice = ordenados.map((r, i) => ({ r, i }))
  return (
    <div className="flex max-h-[min(36rem,80vh)] flex-col">
      <div className="flex items-center gap-3 border-b border-cream-200 px-4">
        {carregando ? (
          <Loader2 className="size-5 shrink-0 animate-spin text-ink-400" aria-hidden />
        ) : (
          <Search className="size-5 shrink-0 text-ink-400" aria-hidden />
        )}
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label="Buscar turmas, matérias e materiais"
          aria-expanded={ordenados.length > 0}
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={idAtivo}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Buscar turmas, matérias e materiais…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={aoTeclar}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink-900 placeholder:text-ink-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={aoFechar}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-ink-600 ring-1 ring-cream-200 hover:bg-cream-100"
        >
          Esc<span className="sr-only"> (fechar a busca)</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {estado}
        <div
          id={idLista}
          role="listbox"
          aria-label="Resultados da busca"
          className={cx(ordenados.length === 0 && 'hidden', 'py-2')}
        >
          {GRUPOS.map((g) => {
            const doGrupo = comIndice.filter(({ r }) => r.tipo === g.tipo)
            if (!doGrupo.length) return null
            const idRotulo = `${id}-g-${g.tipo}`
            return (
              <div key={g.tipo} role="group" aria-labelledby={idRotulo} className="px-2 pb-1">
                <p id={idRotulo} role="presentation" className="px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.1em] text-ink-400 uppercase">
                  {g.rotulo}
                </p>
                {doGrupo.map(({ r, i }) => {
                  const selecionado = i === ativo
                  return (
                    <div
                      key={`${r.tipo}-${r.id}`}
                      id={idOpcao(i)}
                      role="option"
                      aria-selected={selecionado}
                      onMouseMove={() => !selecionado && setAtivo(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => abrir(r)}
                      className={cx(
                        'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2',
                        selecionado ? 'bg-navy-100/70' : 'hover:bg-cream-100',
                      )}
                    >
                      <IconeResultado r={r} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink-900">
                          <Destaque texto={r.titulo} termo={termo} />
                        </p>
                        {r.caminho && <p className="truncate text-xs text-ink-400">{r.caminho}</p>}
                      </div>
                      {ehProfessor && r.status && (
                        <Selo cor={COR_STATUS[r.status]} className="shrink-0">
                          {ROTULO_STATUS[r.status]}
                        </Selo>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {anuncio}
      </p>

      <div className="hidden items-center gap-4 border-t border-cream-200 px-4 py-2.5 text-xs text-ink-400 sm:flex">
        <span>
          <Tecla>↑</Tecla> <Tecla>↓</Tecla> navegar
        </span>
        <span>
          <Tecla>Enter</Tecla> abrir
        </span>
        <span>
          <Tecla>Esc</Tecla> fechar
        </span>
      </div>
    </div>
  )
}

export function Tecla({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        'inline-flex min-w-5 items-center justify-center rounded border border-cream-200 bg-cream-50 px-1 font-sans text-[0.6875rem] font-medium text-ink-600',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

/** Paleta de busca global (Ctrl/⌘+K ou /). */
export function BuscaGlobal({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])

  return (
    <dialog
      ref={ref}
      aria-label="Busca"
      data-busca
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar()
      }}
      className="mx-auto mt-[8vh] mb-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl bg-white p-0 text-ink-900 shadow-xl backdrop:bg-navy-950/50"
    >
      {aberto && <Conteudo aoFechar={aoFechar} />}
    </dialog>
  )
}
