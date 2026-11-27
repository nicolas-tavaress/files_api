import { useRef, type KeyboardEvent } from 'react'
import { cx } from '../ui'

export type ModoAcesso = 'entrar' | 'cadastrar'

const OPCOES: { modo: ModoAcesso; rotulo: string }[] = [
  { modo: 'entrar', rotulo: 'Entrar' },
  { modo: 'cadastrar', rotulo: 'Cadastrar' },
]

/** Seletor Entrar | Cadastrar (grupo de rádio acessível, setas trocam a opção). */
export function SeletorAcesso({ modo, aoMudar }: { modo: ModoAcesso; aoMudar: (m: ModoAcesso) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function tecla(e: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const atual = OPCOES.findIndex((o) => o.modo === modo)
    const prox =
      e.key === 'Home' ? 0 : e.key === 'End' ? OPCOES.length - 1 : (atual + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + OPCOES.length) % OPCOES.length
    aoMudar(OPCOES[prox].modo)
    refs.current[prox]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Acesso"
      onKeyDown={tecla}
      className="grid grid-cols-2 gap-1 rounded-xl bg-cream-200/70 p-1"
    >
      {OPCOES.map(({ modo: m, rotulo }, i) => {
        const ativo = m === modo
        return (
          <button
            key={m}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={ativo}
            tabIndex={ativo ? 0 : -1}
            onClick={() => aoMudar(m)}
            className={cx(
              'h-11 rounded-lg font-display text-base font-semibold transition-colors',
              ativo ? 'bg-white text-navy-900 shadow-sm ring-1 ring-cream-200' : 'text-ink-600 hover:text-ink-900',
            )}
          >
            {rotulo}
          </button>
        )
      })}
    </div>
  )
}
