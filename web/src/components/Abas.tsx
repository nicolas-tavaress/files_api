import type { LucideIcon } from 'lucide-react'
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './ui'

export interface DefAba<Id extends string> {
  id: Id
  rotulo: string
  icone: LucideIcon
  /** Número pequeno ao lado do rótulo (ex.: pessoas na turma). */
  contador?: number
}

/** Lista de abas acessível (setas, Home/End), no padrão WAI-ARIA Tabs. */
export function Abas<Id extends string>({
  abas,
  ativa,
  aoMudar,
  rotulo,
}: {
  abas: readonly DefAba<Id>[]
  ativa: Id
  aoMudar: (id: Id) => void
  rotulo: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function tecla(e: KeyboardEvent<HTMLDivElement>) {
    // Parte da aba focada (não da ativa na URL) para não perder teclas rápidas antes do re-render.
    const focada = refs.current.findIndex((el) => el === document.activeElement)
    const atual = focada >= 0 ? focada : abas.findIndex((a) => a.id === ativa)
    let prox: number | null = null
    if (e.key === 'ArrowRight') prox = (atual + 1) % abas.length
    else if (e.key === 'ArrowLeft') prox = (atual - 1 + abas.length) % abas.length
    else if (e.key === 'Home') prox = 0
    else if (e.key === 'End') prox = abas.length - 1
    if (prox === null) return
    e.preventDefault()
    aoMudar(abas[prox].id)
    refs.current[prox]?.focus()
  }

  return (
    <div className="-mx-4 mb-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-cream-200 px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={rotulo} className="flex gap-1" onKeyDown={tecla}>
        {abas.map(({ id, rotulo: texto, icone: Icone, contador }, i) => {
          const sel = id === ativa
          return (
            <button
              key={id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`aba-${id}`}
              aria-selected={sel}
              aria-controls={`painel-${id}`}
              tabIndex={sel ? 0 : -1}
              onClick={() => aoMudar(id)}
              className={cx(
                '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 focus-visible:ring-inset',
                sel
                  ? 'border-brand-500 text-navy-900'
                  : 'border-transparent text-ink-600 hover:border-cream-200 hover:text-ink-900',
              )}
            >
              <Icone className={cx('size-4', sel ? 'text-brand-500' : 'text-ink-400')} aria-hidden />
              {texto}
              {contador !== undefined && (
                <span className="rounded-full bg-cream-200/70 px-1.5 text-xs text-ink-600">{contador}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function PainelAba({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`painel-${id}`} aria-labelledby={`aba-${id}`} tabIndex={-1}>
      {children}
    </div>
  )
}
