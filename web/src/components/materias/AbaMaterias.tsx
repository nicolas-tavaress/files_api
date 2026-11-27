import { useQuery } from '@tanstack/react-query'
import { BookOpen, CalendarDays, ChevronRight, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { mensagemDeErro } from '../../api/errors'
import type { Materia } from '../../api/types'
import { plural } from '../turmas/CartaoTurma'
import { Botao, CaixaErro, Carregando, Vazio } from '../ui'
import { ModalExcluirMateria, ModalMateria } from './ModalMateria'

type EstadoModal = { tipo: 'nova' } | { tipo: 'editar'; materia: Materia } | { tipo: 'excluir'; materia: Materia } | null

export function AbaMaterias({ turmaId, podeEditar }: { turmaId: string; podeEditar: boolean }) {
  const navegar = useNavigate()
  const [modal, setModal] = useState<EstadoModal>(null)
  const [chave, setChave] = useState(0)
  const materias = useQuery({ queryKey: ['materias', turmaId], queryFn: () => api.materias.listar(turmaId) })

  const abrir = (m: NonNullable<EstadoModal>) => {
    setChave((k) => k + 1)
    setModal(m)
  }
  const fechar = () => setModal(null)

  const lista = [...(materias.data ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const botaoNova = (
    <Botao variante="destaque" icone={<Plus className="size-4" aria-hidden />} onClick={() => abrir({ tipo: 'nova' })}>
      Nova matéria
    </Botao>
  )

  return (
    <section aria-label="Matérias">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600" aria-live="polite">
          {materias.data ? plural(lista.length, 'matéria', 'matérias') : ' '}
        </p>
        {podeEditar && lista.length > 0 && botaoNova}
      </div>

      {materias.isPending ? (
        <Carregando texto="Carregando matérias…" />
      ) : materias.isError ? (
        <CaixaErro>
          Não foi possível carregar as matérias. {mensagemDeErro(materias.error)}{' '}
          <button type="button" className="font-medium underline" onClick={() => materias.refetch()}>
            Tentar de novo
          </button>
        </CaixaErro>
      ) : lista.length === 0 ? (
        podeEditar ? (
          <Vazio
            icone={<BookOpen className="size-8" aria-hidden />}
            titulo="Crie a primeira matéria"
            descricao="Cada matéria reúne as próprias aulas e materiais. Ex.: Banco de Dados, Engenharia de Software."
            acao={botaoNova}
          />
        ) : (
          <Vazio
            icone={<BookOpen className="size-8" aria-hidden />}
            titulo="Nenhuma matéria ainda"
            descricao="Quando o professor cadastrar as matérias da turma, elas aparecem aqui."
          />
        )
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((m) => (
            <li key={m.id} className="flex">
              <CartaoMateria
                materia={m}
                podeEditar={podeEditar}
                aoEditar={() => abrir({ tipo: 'editar', materia: m })}
                aoExcluir={() => abrir({ tipo: 'excluir', materia: m })}
              />
            </li>
          ))}
        </ul>
      )}

      {podeEditar && (modal?.tipo === 'nova' || modal?.tipo === 'editar') && (
        <ModalMateria
          key={chave}
          aberto
          aoFechar={fechar}
          turmaId={turmaId}
          materia={modal.tipo === 'editar' ? modal.materia : undefined}
          aoCriar={(m) => navegar(`/materias/${m.id}`)}
        />
      )}
      {podeEditar && modal?.tipo === 'excluir' && (
        <ModalExcluirMateria key={chave} materia={modal.materia} aoFechar={fechar} />
      )}
    </section>
  )
}

function CartaoMateria({
  materia: m,
  podeEditar,
  aoEditar,
  aoExcluir,
}: {
  materia: Materia
  podeEditar: boolean
  aoEditar: () => void
  aoExcluir: () => void
}) {
  return (
    <div className="group relative flex w-full flex-col rounded-xl bg-white ring-1 ring-cream-200 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-navy-700/25 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-navy-700">
      <div className="flex items-start gap-3 p-5 pb-0">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-brand-400" aria-hidden>
          <BookOpen className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg leading-snug font-semibold break-words text-ink-900">
            {/* O link cobre o cartão inteiro (::after); os botões ficam acima dele. */}
            <Link
              to={`/materias/${m.id}`}
              className="rounded after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none"
            >
              {m.nome}
            </Link>
          </h3>
          {m.descricao && <p className="mt-1 line-clamp-2 text-sm break-words text-ink-600">{m.descricao}</p>}
        </div>
        {podeEditar && (
          <div className="relative z-10 -mt-1 -mr-2 flex shrink-0 gap-0.5">
            <button
              type="button"
              onClick={aoEditar}
              className="rounded-md p-2 text-ink-400 hover:bg-cream-100 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
              aria-label={`Editar matéria ${m.nome}`}
              title="Editar matéria"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={aoExcluir}
              className="rounded-md p-2 text-ink-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              aria-label={`Excluir matéria ${m.nome}`}
              title="Excluir matéria"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div className="flex-1" />
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-cream-200 px-5 py-3 text-sm text-ink-600">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 text-ink-400" aria-hidden />
            {plural(m.totalAulas, 'aula', 'aulas')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="size-4 text-ink-400" aria-hidden />
            {plural(m.totalMateriais, 'material', 'materiais')}
          </span>
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-navy-900"
          aria-hidden
        />
      </div>
    </div>
  )
}
