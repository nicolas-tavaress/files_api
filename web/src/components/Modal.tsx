import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from './ui'

/** Modal acessível baseado em <dialog>. Fecha com Esc e clique fora. */
export function Modal({
  aberto,
  aoFechar,
  titulo,
  children,
  rodape,
  largura = 'md',
}: {
  aberto: boolean
  aoFechar: () => void
  titulo: string
  children: ReactNode
  rodape?: ReactNode
  largura?: 'sm' | 'md' | 'lg'
}) {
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
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar()
      }}
      className={cx(
        'm-auto w-[calc(100%-2rem)] rounded-2xl bg-white p-0 text-ink-900 shadow-xl backdrop:bg-navy-950/50',
        largura === 'sm' && 'max-w-sm',
        largura === 'md' && 'max-w-lg',
        largura === 'lg' && 'max-w-2xl',
      )}
    >
      {aberto && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
            <h2 className="text-lg font-semibold">{titulo}</h2>
            <button
              type="button"
              onClick={aoFechar}
              className="rounded-md p-1 text-ink-400 hover:bg-cream-100 hover:text-ink-900"
              aria-label="Fechar"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {rodape && <div className="flex justify-end gap-2 border-t border-cream-200 px-5 py-3">{rodape}</div>}
        </div>
      )}
    </dialog>
  )
}
