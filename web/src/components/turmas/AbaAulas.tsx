import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronRight, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../api/client'
import { mensagemDeErro } from '../../api/errors'
import type { Aula } from '../../api/types'
import { formatarData } from '../../lib/formatos'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, CaixaErro, Carregando, Vazio } from '../ui'
import { plural } from './CartaoTurma'
import { ModalAula, invalidarAulas } from './ModalAula'

export const rotuloAula = (n: number) => `Aula ${String(n).padStart(2, '0')}`

type EstadoModal = { tipo: 'nova' } | { tipo: 'editar'; aula: Aula } | { tipo: 'excluir'; aula: Aula } | null

export function AbaAulas({
  turmaId,
  materiaId,
  podeEditar,
  aoAbrirAula,
}: {
  turmaId: string
  materiaId: string
  podeEditar: boolean
  aoAbrirAula: (aulaId: string) => void
}) {
  const [modal, setModal] = useState<EstadoModal>(null)
  const [chave, setChave] = useState(0)
  const aulas = useQuery({ queryKey: ['aulas', materiaId], queryFn: () => api.aulas.listar(materiaId) })

  const abrir = (m: NonNullable<EstadoModal>) => {
    setChave((k) => k + 1)
    setModal(m)
  }
  const fechar = () => setModal(null)

  const lista = [...(aulas.data ?? [])].sort((a, b) => a.numero - b.numero)
  const proximoNumero = lista.reduce((max, a) => Math.max(max, a.numero), 0) + 1

  return (
    <section aria-label="Aulas">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600">
          {aulas.data ? plural(lista.length, 'aula registrada', 'aulas registradas') : ' '}
        </p>
        {podeEditar && (
          <Botao icone={<Plus className="size-4" aria-hidden />} onClick={() => abrir({ tipo: 'nova' })}>
            Nova aula
          </Botao>
        )}
      </div>

      {aulas.isPending ? (
        <Carregando texto="Carregando aulas…" />
      ) : aulas.isError ? (
        <CaixaErro>Não foi possível carregar as aulas. {mensagemDeErro(aulas.error)}</CaixaErro>
      ) : lista.length === 0 ? (
        <Vazio
          icone={<CalendarDays className="size-8" aria-hidden />}
          titulo="Nenhuma aula registrada"
          descricao={
            podeEditar
              ? 'Registre as aulas para organizar os materiais por encontro.'
              : 'Quando o professor registrar as aulas, elas aparecem aqui.'
          }
        />
      ) : (
        <ol className="space-y-3">
          {lista.map((a) => (
            <li key={a.id} className="flex items-stretch rounded-xl bg-white ring-1 ring-cream-200">
              <button
                type="button"
                onClick={() => aoAbrirAula(a.id)}
                className="group flex min-w-0 flex-1 items-start gap-3 rounded-xl p-4 text-left hover:bg-cream-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700 sm:gap-4"
                aria-label={`${rotuloAula(a.numero)}: ${a.titulo}. Ver materiais`}
              >
                <span className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-navy-900 px-2 py-1.5 text-white">
                  <span className="text-[10px] font-semibold tracking-[0.12em] text-brand-400 uppercase">Aula</span>
                  <span className="font-display text-xl leading-none font-semibold">
                    {String(a.numero).padStart(2, '0')}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-600">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5 text-ink-400" aria-hidden />
                      {formatarData(a.dataAula)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="size-3.5 text-ink-400" aria-hidden />
                      {plural(a.totalMateriais, 'material', 'materiais')}
                    </span>
                  </span>
                  <span className="mt-1 block font-semibold break-words text-ink-900">{a.titulo}</span>
                  {a.descricao && (
                    <span className="mt-0.5 line-clamp-2 block text-sm break-words text-ink-600">{a.descricao}</span>
                  )}
                </span>
                <ChevronRight
                  className="mt-1 size-4 shrink-0 self-center text-ink-400 group-hover:text-navy-900"
                  aria-hidden
                />
              </button>
              {podeEditar && (
                <div className="flex shrink-0 flex-col justify-center gap-1 border-l border-cream-200 px-1.5 py-2 sm:flex-row sm:items-center sm:px-2">
                  <button
                    type="button"
                    onClick={() => abrir({ tipo: 'editar', aula: a })}
                    className="rounded-md p-2 text-ink-400 hover:bg-cream-100 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
                    aria-label={`Editar ${rotuloAula(a.numero)}`}
                    title="Editar aula"
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => abrir({ tipo: 'excluir', aula: a })}
                    className="rounded-md p-2 text-ink-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    aria-label={`Excluir ${rotuloAula(a.numero)}`}
                    title="Excluir aula"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {podeEditar && (modal?.tipo === 'nova' || modal?.tipo === 'editar') && (
        <ModalAula
          key={chave}
          aberto
          aoFechar={fechar}
          turmaId={turmaId}
          materiaId={materiaId}
          aula={modal.tipo === 'editar' ? modal.aula : undefined}
          numeroSugerido={proximoNumero}
        />
      )}
      {podeEditar && modal?.tipo === 'excluir' && (
        <ModalExcluirAula key={chave} aula={modal.aula} turmaId={turmaId} materiaId={materiaId} aoFechar={fechar} />
      )}
    </section>
  )
}

function ModalExcluirAula({
  aula,
  turmaId,
  materiaId,
  aoFechar,
}: {
  aula: Aula
  turmaId: string
  materiaId: string
  aoFechar: () => void
}) {
  const qc = useQueryClient()
  const avisar = useToast()
  const excluir = useMutation({
    mutationFn: () => api.aulas.excluir(aula.id),
    onSuccess: () => {
      invalidarAulas(qc, turmaId, materiaId)
      avisar(`${rotuloAula(aula.numero)} excluída`)
      aoFechar()
    },
  })

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo="Excluir aula?"
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao
            variante="perigo"
            icone={<Trash2 className="size-4" aria-hidden />}
            carregando={excluir.isPending}
            onClick={() => excluir.mutate()}
          >
            Excluir aula
          </Botao>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-600">
        <p>
          <strong className="text-ink-900">
            {rotuloAula(aula.numero)} · {aula.titulo}
          </strong>{' '}
          será excluída. Materiais em rascunho ou arquivados ligados a ela continuam na matéria, sem aula.
        </p>
        {excluir.error && <CaixaErro>{mensagemDeErro(excluir.error)}</CaixaErro>}
      </div>
    </Modal>
  )
}
