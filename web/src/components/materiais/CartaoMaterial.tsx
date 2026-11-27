import { CalendarDays, Download, Paperclip } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Aula, Material } from '../../api/types'
import { formatarData, ROTULO_STATUS, ROTULO_TIPO } from '../../lib/formatos'
import { Selo, cx } from '../ui'
import { COR_STATUS, rotuloAula } from './cache'
import { IconeMaterial } from './IconeArquivo'

export function CartaoMaterial({
  material: m,
  aula,
  mostrarStatus,
  aoBaixar,
  baixando,
}: {
  material: Material
  aula?: Aula
  mostrarStatus: boolean
  aoBaixar: () => void
  baixando: boolean
}) {
  const unico = m.anexos.length === 1 ? m.anexos[0] : undefined
  const data = m.publicadoEm ?? m.atualizadoEm

  return (
    <li className="relative flex items-start gap-3 rounded-xl bg-white p-4 ring-1 ring-cream-200 transition-shadow has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand-500 hover:shadow-sm hover:ring-navy-700/25">
      <IconeMaterial material={m} />
      <div className="min-w-0 flex-1">
        <h3 className="font-sans text-sm font-semibold text-ink-900 sm:text-base">
          <Link
            to={`/materiais/${m.id}`}
            className="break-words after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
          >
            {m.titulo}
          </Link>
        </h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Selo cor="navy">{ROTULO_TIPO[m.tipo]}</Selo>
          {mostrarStatus && <Selo cor={COR_STATUS[m.status]}>{ROTULO_STATUS[m.status]}</Selo>}
          {aula && <Selo>{rotuloAula(aula)}</Selo>}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-400">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" aria-hidden />
            {m.publicadoEm ? 'Publicado em ' : 'Atualizado em '}
            {formatarData(data)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Paperclip className="size-3.5" aria-hidden />
            {m.anexos.length === 0 ? 'Sem arquivos' : m.anexos.length === 1 ? '1 arquivo' : `${m.anexos.length} arquivos`}
          </span>
        </p>
      </div>
      {unico && (
        <button
          type="button"
          onClick={aoBaixar}
          disabled={baixando}
          className={cx(
            'relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-600 ring-1 ring-inset ring-cream-200 hover:bg-cream-50 hover:text-navy-900 disabled:opacity-60',
          )}
          aria-label={`Baixar ${unico.nomeOriginal}`}
          title={`Baixar ${unico.nomeOriginal}`}
        >
          <Download className={cx('size-4', baixando && 'animate-pulse')} aria-hidden />
        </button>
      )}
    </li>
  )
}
