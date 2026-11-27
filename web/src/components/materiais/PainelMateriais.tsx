// Painel de materiais de uma matéria, embutido em MateriaDetalhe.
import { useQuery } from '@tanstack/react-query'
import { FolderOpen, Plus, Search, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/client'
import { mensagemDeErro } from '../../api/errors'
import {
  STATUS_MATERIAL,
  TIPOS_MATERIAL,
  type FiltrosMaterial,
  type StatusMaterial,
  type TipoMaterial,
  type MateriaDetalhe,
} from '../../api/types'
import { ROTULO_STATUS, ROTULO_TIPO } from '../../lib/formatos'
import { Botao, CaixaErro, Carregando, Input, Select, Vazio } from '../ui'
import { rotuloAula } from './cache'
import { CartaoMaterial } from './CartaoMaterial'
import { ModalNovoMaterial } from './ModalNovoMaterial'
import { useBaixarAnexo } from './useBaixarAnexo'

export interface PainelMateriaisProps {
  materia: MateriaDetalhe
  /** Professor da turma: cria materiais e filtra por status. */
  podeEditar: boolean
}

function useDebounce<T>(valor: T, ms = 250): T {
  const [v, setV] = useState(valor)
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return v
}

/** Lê o parâmetro de URL `?aula=<aulaId>` para filtrar por aula. */
export function PainelMateriais({ materia, podeEditar: ehProfessor }: PainelMateriaisProps) {
  const id = useId()
  const [params, setParams] = useSearchParams()
  const aulaId = params.get('aula') ?? ''
  const [busca, setBusca] = useState('')
  const q = useDebounce(busca.trim())
  const [tipo, setTipo] = useState<TipoMaterial | ''>('')
  const [status, setStatus] = useState<StatusMaterial | ''>('')
  const [novoAberto, setNovoAberto] = useState(false)
  const { baixar, baixandoId } = useBaixarAnexo()

  const aulas = useQuery({ queryKey: ['aulas', materia.id], queryFn: () => api.aulas.listar(materia.id) })
  const listaAulas = useMemo(
    () => [...(aulas.data ?? [])].sort((a, b) => a.numero - b.numero),
    [aulas.data],
  )
  const aulaPorId = useMemo(() => new Map(listaAulas.map((a) => [a.id, a])), [listaAulas])

  const filtros: FiltrosMaterial = useMemo(() => {
    const f: FiltrosMaterial = {}
    if (aulaId) f.aulaId = aulaId
    if (tipo) f.tipo = tipo
    if (status && ehProfessor) f.status = status
    if (q) f.q = q
    return f
  }, [aulaId, tipo, status, q, ehProfessor])

  const materiais = useQuery({
    queryKey: ['materiais', materia.id, filtros],
    queryFn: () => api.materiais.listar(materia.id, filtros),
    placeholderData: (anterior) => anterior,
  })

  function mudarAula(valor: string) {
    setParams(
      () => {
        const p = new URLSearchParams(window.location.search)
        if (valor) p.set('aula', valor)
        else p.delete('aula')
        return p
      },
      { replace: true },
    )
  }

  const temFiltro = !!(aulaId || tipo || (status && ehProfessor) || busca.trim())
  function limpar() {
    setBusca('')
    setTipo('')
    setStatus('')
    mudarAula('')
  }

  const lista = materiais.data ?? []

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={`${id}-titulo`} className="text-lg font-semibold text-ink-900">
            Materiais
          </h2>
          <p className="text-sm text-ink-600" aria-live="polite">
            {materiais.isPending
              ? 'Carregando…'
              : lista.length === 1
                ? '1 material'
                : `${lista.length} materiais`}
            {temFiltro && !materiais.isPending && ' com os filtros atuais'}
          </p>
        </div>
        {ehProfessor && (
          <Botao variante="destaque" icone={<Plus className="size-4" aria-hidden />} onClick={() => setNovoAberto(true)}>
            Novo material
          </Botao>
        )}
      </div>

      <div
        role="search"
        className={
          ehProfessor
            ? 'grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_10.5rem_12rem_10.5rem]'
            : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_10.5rem_12rem]'
        }
      >
        <div className="relative sm:col-span-2 lg:col-span-1">
          <label htmlFor={`${id}-busca`} className="sr-only">
            Buscar materiais
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <Input
            id={`${id}-busca`}
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por título, descrição ou arquivo"
            className="pl-9"
          />
        </div>
        <div>
          <label htmlFor={`${id}-tipo`} className="sr-only">
            Filtrar por tipo
          </label>
          <Select id={`${id}-tipo`} value={tipo} onChange={(e) => setTipo(e.target.value as TipoMaterial | '')}>
            <option value="">Todos os tipos</option>
            {TIPOS_MATERIAL.map((t) => (
              <option key={t} value={t}>
                {ROTULO_TIPO[t]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor={`${id}-aula`} className="sr-only">
            Filtrar por aula
          </label>
          <Select id={`${id}-aula`} value={aulaId} onChange={(e) => mudarAula(e.target.value)}>
            <option value="">Todas as aulas</option>
            {aulaId && !aulaPorId.has(aulaId) && <option value={aulaId}>Aula selecionada</option>}
            {listaAulas.map((a) => (
              <option key={a.id} value={a.id}>
                {rotuloAula(a)} · {a.titulo}
              </option>
            ))}
          </Select>
        </div>
        {ehProfessor && (
          <div>
            <label htmlFor={`${id}-status`} className="sr-only">
              Filtrar por status
            </label>
            <Select
              id={`${id}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusMaterial | '')}
            >
              <option value="">Todos os status</option>
              {STATUS_MATERIAL.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_STATUS[s]}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {temFiltro && (
        <button
          type="button"
          onClick={limpar}
          className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-brand-600 hover:text-brand-500"
        >
          <X className="size-4" aria-hidden />
          Limpar filtros
        </button>
      )}

      {materiais.isPending ? (
        <Carregando texto="Carregando materiais…" />
      ) : materiais.isError ? (
        <CaixaErro>{mensagemDeErro(materiais.error)}</CaixaErro>
      ) : lista.length === 0 ? (
        temFiltro ? (
          <Vazio
            icone={<Search className="size-8" aria-hidden />}
            titulo="Nenhum material encontrado"
            descricao="Tente outra busca ou remova algum filtro."
            acao={
              <Botao variante="secundario" onClick={limpar}>
                Limpar filtros
              </Botao>
            }
          />
        ) : (
          <Vazio
            icone={<FolderOpen className="size-8" aria-hidden />}
            titulo="Nenhum material ainda"
            descricao={
              ehProfessor
                ? 'Envie os slides ou a atividade da aula de hoje. Leva menos de um minuto.'
                : 'Quando o professor publicar materiais, eles aparecem aqui.'
            }
            acao={
              ehProfessor ? (
                <Botao variante="destaque" icone={<Plus className="size-4" aria-hidden />} onClick={() => setNovoAberto(true)}>
                  Novo material
                </Botao>
              ) : undefined
            }
          />
        )
      ) : (
        <ul className="grid gap-3" aria-busy={materiais.isFetching}>
          {lista.map((m) => (
            <CartaoMaterial
              key={m.id}
              material={m}
              aula={m.aulaId ? aulaPorId.get(m.aulaId) : undefined}
              mostrarStatus={ehProfessor}
              aoBaixar={() => m.anexos[0] && baixar(m.anexos[0])}
              baixando={baixandoId === m.anexos[0]?.id}
            />
          ))}
        </ul>
      )}

      {ehProfessor && (
        <ModalNovoMaterial
          aberto={novoAberto}
          aoFechar={() => setNovoAberto(false)}
          turmaId={materia.turmaId}
          materiaId={materia.id}
          aulas={listaAulas}
          aulaInicial={aulaId || undefined}
        />
      )}
    </section>
  )
}
