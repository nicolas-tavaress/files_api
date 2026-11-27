import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { cx } from './ui'

export interface ItemTrilha {
  rotulo: string
  /** Sem `para`, o item é a página atual. */
  para?: string
}

/** Breadcrumb: Minhas turmas › turma › … O último item é a página atual. */
export function Trilha({ itens, className = 'mb-4' }: { itens: ItemTrilha[]; className?: string }) {
  return (
    <nav aria-label="Trilha de navegação" className={cx('text-sm', className)}>
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-ink-600">
        {itens.map((item, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <li aria-hidden className="shrink-0 text-ink-400">
                <ChevronRight className="size-4" />
              </li>
            )}
            <li className="min-w-0 max-w-full">
              {item.para ? (
                <Link
                  to={item.para}
                  className="block max-w-[70vw] truncate rounded hover:text-ink-900 hover:underline sm:max-w-xs"
                >
                  {item.rotulo}
                </Link>
              ) : (
                <span
                  className="block max-w-[70vw] truncate font-medium text-ink-900 sm:max-w-md"
                  aria-current="page"
                >
                  {item.rotulo}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}
