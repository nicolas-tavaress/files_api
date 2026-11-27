import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cx } from './ui'

/** Botão "← Voltar para …" no topo das páginas internas. */
export function Voltar({ para, rotulo, className = 'mb-5' }: { para: string; rotulo: string; className?: string }) {
  return (
    <Link
      to={para}
      className={cx(
        'inline-flex h-9 max-w-full items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-ink-900 ring-1 ring-cream-200 transition-colors ring-inset hover:bg-cream-50',
        className,
      )}
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden />
      <span className="truncate">Voltar para {rotulo}</span>
    </Link>
  )
}
