import { useQuery } from '@tanstack/react-query'
import { BookOpen, ChevronRight, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useMatch } from 'react-router-dom'
import { api } from '../api/client'
import type { Turma } from '../api/types'
import { cx } from './ui'

/** Foco visível dentro da área com rolagem (o contorno externo seria cortado). */
export const FOCO_NAV = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-400'

/** Turma e matéria da página atual, para expandir e destacar a árvore. */
function useLocalAtual() {
  const naTurma = useMatch('/turmas/:turmaId')
  const naMateria = useMatch('/materias/:materiaId')
  const noMaterial = useMatch('/materiais/:materialId')
  const materiaId = naMateria?.params.materiaId ?? ''
  const materialId = noMaterial?.params.materialId ?? ''

  // Mesmas chaves das páginas: reaproveita o cache, sem pedido extra.
  const materia = useQuery({
    queryKey: ['materia', materiaId],
    queryFn: () => api.materias.obter(materiaId),
    enabled: !!materiaId,
    retry: false,
  })
  const material = useQuery({
    queryKey: ['material', materialId],
    queryFn: () => api.materiais.obter(materialId),
    enabled: !!materialId,
    retry: false,
  })

  if (naTurma) return { turmaId: naTurma.params.turmaId ?? '', materiaId: '' }
  if (naMateria) return { turmaId: materia.data?.turmaId ?? '', materiaId }
  if (noMaterial) return { turmaId: material.data?.turmaId ?? '', materiaId: material.data?.materiaId ?? '' }
  return { turmaId: '', materiaId: '' }
}

function ItemTurma({
  turma,
  aberto,
  aoAlternar,
  materiaAtual,
  aoNavegar,
}: {
  turma: Turma
  aberto: boolean
  aoAlternar: () => void
  materiaAtual: string
  aoNavegar?: () => void
}) {
  const materias = useQuery({
    queryKey: ['materias', turma.id],
    queryFn: () => api.materias.listar(turma.id),
    enabled: aberto,
  })
  const idLista = `nav-materias-${turma.id}`

  return (
    <li>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={aoAlternar}
          aria-expanded={aberto}
          aria-controls={idLista}
          aria-label={`${aberto ? 'Ocultar' : 'Mostrar'} matérias de ${turma.nome}`}
          className={cx(
            'flex size-7 shrink-0 items-center justify-center rounded-md text-navy-100/60 hover:bg-white/10 hover:text-white',
            FOCO_NAV,
          )}
        >
          <ChevronRight className={cx('size-4 transition-transform', aberto && 'rotate-90')} aria-hidden />
        </button>
        <NavLink
          to={`/turmas/${turma.id}`}
          end
          onClick={aoNavegar}
          title={turma.nome}
          className={({ isActive }) =>
            cx(
              'min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-sm transition-colors',
              FOCO_NAV,
              isActive ? 'bg-white/10 font-medium text-white' : 'text-navy-100/75 hover:bg-white/5 hover:text-white',
            )
          }
        >
          {turma.nome}
        </NavLink>
      </div>

      {aberto && (
        <div id={idLista} className="mt-0.5 mb-1 ml-[0.85rem] border-l border-white/10 pl-2">
          {materias.isPending ? (
            <p className="flex items-center gap-2 px-2 py-1.5 text-xs text-navy-100/60" role="status">
              <Loader2 className="size-3 animate-spin" aria-hidden />
              Carregando matérias…
            </p>
          ) : materias.isError ? (
            <p className="px-2 py-1.5 text-xs text-navy-100/60">
              Não foi possível carregar.{' '}
              <button type="button" className={cx('underline hover:text-white', FOCO_NAV)} onClick={() => materias.refetch()}>
                Tentar de novo
              </button>
            </p>
          ) : materias.data.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-navy-100/60">Nenhuma matéria ainda</p>
          ) : (
            <ul className="space-y-0.5">
              {materias.data.map((m) => (
                <li key={m.id}>
                  <NavLink
                    to={`/materias/${m.id}`}
                    end
                    onClick={aoNavegar}
                    title={m.nome}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-2 rounded-md px-2 py-1.5 text-[0.8125rem] transition-colors',
                        FOCO_NAV,
                        isActive
                          ? 'bg-white/10 font-medium text-white'
                          : m.id === materiaAtual
                            ? 'text-white hover:bg-white/5'
                            : 'text-navy-100/70 hover:bg-white/5 hover:text-white',
                      )
                    }
                  >
                    <BookOpen
                      className={cx('size-3.5 shrink-0', m.id === materiaAtual ? 'text-brand-400' : 'opacity-60')}
                      aria-hidden
                    />
                    <span className="min-w-0 truncate">{m.nome}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}

/** Árvore Turma → Matérias na barra lateral. A turma da página atual abre sozinha. */
export function NavTurmas({ aoNavegar }: { aoNavegar?: () => void }) {
  const turmas = useQuery({ queryKey: ['turmas'], queryFn: () => api.turmas.listar() })
  const { turmaId, materiaId } = useLocalAtual()
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set(turmaId ? [turmaId] : []))
  const [turmaVista, setTurmaVista] = useState(turmaId)

  // Ao chegar numa turma nova (por qualquer caminho), ela aparece expandida.
  if (turmaId !== turmaVista) {
    setTurmaVista(turmaId)
    if (turmaId && !abertas.has(turmaId)) setAbertas(new Set([...abertas, turmaId]))
  }

  function alternar(id: string) {
    setAbertas((atual) => {
      const n = new Set(atual)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  if (turmas.isPending) {
    return (
      <p className="flex items-center gap-2 px-3 py-1.5 text-xs text-navy-100/60" role="status">
        <Loader2 className="size-3 animate-spin" aria-hidden />
        Carregando turmas…
      </p>
    )
  }
  if (turmas.isError) return <p className="px-3 py-1.5 text-xs text-navy-100/60">Não foi possível carregar as turmas.</p>
  if (turmas.data.length === 0) return <p className="px-3 py-1.5 text-xs text-navy-100/60">Nenhuma turma ainda</p>

  return (
    <ul className="space-y-0.5" aria-label="Turmas e matérias">
      {turmas.data.map((t) => (
        <ItemTurma
          key={t.id}
          turma={t}
          aberto={abertas.has(t.id)}
          aoAlternar={() => alternar(t.id)}
          materiaAtual={materiaId}
          aoNavegar={aoNavegar}
        />
      ))}
    </ul>
  )
}
