import { BookOpen, FileText, History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useRecentes } from '../lib/recentes'

const relativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })

function haQuanto(iso: string): string {
  const seg = (new Date(iso).getTime() - Date.now()) / 1000
  if (!Number.isFinite(seg)) return ''
  if (seg > -60) return 'agora há pouco'
  const min = Math.round(seg / 60)
  if (min > -60) return relativo.format(min, 'minute')
  const h = Math.round(min / 60)
  if (h > -24) return relativo.format(h, 'hour')
  return relativo.format(Math.round(h / 24), 'day')
}

/** Últimas matérias e materiais abertos. Não aparece se a lista estiver vazia. */
export function ContinuarDeOndeParou() {
  const { itens } = useRecentes()
  if (!itens.length) return null

  return (
    <section aria-labelledby="continuar-titulo" className="mb-8">
      <h2 id="continuar-titulo" className="mb-3 flex items-center gap-2 text-base font-semibold text-ink-900">
        <History className="size-4 text-brand-600" aria-hidden />
        Continuar de onde parou
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {itens.map((i) => {
          const Icone = i.tipo === 'MATERIA' ? BookOpen : FileText
          return (
            <li key={`${i.tipo}-${i.id}`} className="min-w-0">
              <Link
                to={i.tipo === 'MATERIA' ? `/materias/${i.id}` : `/materiais/${i.id}`}
                className="flex h-full items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-cream-200 transition-shadow hover:shadow-md hover:ring-navy-100"
              >
                <span
                  aria-hidden
                  className={
                    i.tipo === 'MATERIA'
                      ? 'flex size-8 shrink-0 items-center justify-center rounded-lg bg-navy-100 text-navy-900'
                      : 'flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-600'
                  }
                >
                  <Icone className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-900">{i.titulo}</span>
                  {i.caminho && <span className="block truncate text-xs text-ink-400">{i.caminho}</span>}
                  <span className="mt-0.5 block text-xs text-ink-400">
                    <span className="sr-only">{i.tipo === 'MATERIA' ? 'Matéria' : 'Material'}, aberto </span>
                    {haQuanto(i.visitadoEm)}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
