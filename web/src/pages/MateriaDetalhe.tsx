import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, FileText, Pencil, SearchX, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { ApiError, mensagemDeErro } from '../api/errors'
import { useAuth } from '../auth/AuthProvider'
import { Abas, PainelAba, type DefAba } from '../components/Abas'
import { useAbaNaUrl } from '../components/useAbaNaUrl'
import { PainelMateriais } from '../components/materiais/PainelMateriais'
import { ModalExcluirMateria, ModalMateria } from '../components/materias/ModalMateria'
import { Voltar } from '../components/Voltar'
import { AbaAulas } from '../components/turmas/AbaAulas'
import { Botao, CaixaErro, Carregando, Vazio } from '../components/ui'
import { useRecentes } from '../lib/recentes'
import { useTituloPagina } from '../lib/useTituloPagina'

const IDS_ABAS = ['materiais', 'aulas'] as const
type IdAba = (typeof IDS_ABAS)[number]

export default function MateriaDetalhe() {
  const { materiaId = '' } = useParams()
  const { ehProfessor } = useAuth()
  const [aba, irPara] = useAbaNaUrl(IDS_ABAS)
  const [modal, setModal] = useState<'editar' | 'excluir' | null>(null)
  const [chaveModal, setChaveModal] = useState(0)

  const materia = useQuery({
    queryKey: ['materia', materiaId],
    queryFn: () => api.materias.obter(materiaId),
    retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
  })
  const turmaId = materia.data?.turmaId ?? ''
  // Só o professor da turma recebe o código de convite: é o que libera a edição.
  const turma = useQuery({
    queryKey: ['turma', turmaId],
    queryFn: () => api.turmas.obter(turmaId),
    enabled: !!turmaId && ehProfessor,
  })

  const naoEncontrada = materia.error instanceof ApiError && materia.error.status === 404
  const d = materia.data
  useTituloPagina(d ? `${d.nome} · ${d.turma.nome}` : naoEncontrada ? 'Matéria não encontrada' : 'Matéria')

  // "Continuar de onde parou": registra a visita; some da lista se deixou de existir.
  const { registrar, remover } = useRecentes()
  const [idVisto, nomeVisto, turmaVista] = [d?.id, d?.nome, d?.turma.nome]
  useEffect(() => {
    if (idVisto && nomeVisto) registrar({ tipo: 'MATERIA', id: idVisto, titulo: nomeVisto, caminho: turmaVista ?? '' })
  }, [idVisto, nomeVisto, turmaVista, registrar])
  useEffect(() => {
    if (naoEncontrada) remover('MATERIA', materiaId)
  }, [naoEncontrada, materiaId, remover])

  if (materia.isPending) return <Carregando texto="Carregando matéria…" />

  if (materia.isError) {
    if (materia.error instanceof ApiError && materia.error.status === 404) {
      return (
        <div className="py-8">
          <Vazio
            icone={<SearchX className="size-8" aria-hidden />}
            titulo="Matéria não encontrada"
            descricao="Ela pode ter sido removida, ou você não faz parte da turma dela."
            acao={
              <Link
                to="/turmas"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Voltar para minhas turmas
              </Link>
            }
          />
        </div>
      )
    }
    return (
      <CaixaErro>
        Não foi possível carregar a matéria. {mensagemDeErro(materia.error)}{' '}
        <button type="button" className="font-medium underline" onClick={() => materia.refetch()}>
          Tentar de novo
        </button>
      </CaixaErro>
    )
  }

  const m = materia.data
  const podeEditar = ehProfessor && Boolean(turma.data?.codigoConvite)
  const urlTurma = `/turmas/${m.turma.id}`
  const abas: DefAba<IdAba>[] = [
    { id: 'materiais', rotulo: 'Materiais', icone: FileText, contador: m.totalMateriais },
    { id: 'aulas', rotulo: 'Aulas', icone: CalendarDays, contador: m.totalAulas },
  ]

  const abrir = (qual: 'editar' | 'excluir') => {
    setChaveModal((k) => k + 1)
    setModal(qual)
  }

  return (
    <>
      <Voltar para={urlTurma} rotulo={m.turma.nome} />

      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold tracking-[0.14em] break-words text-brand-600 uppercase">
            {m.turma.nome}
          </p>
          <h1 className="text-2xl font-semibold break-words text-ink-900 sm:text-3xl">{m.nome}</h1>
          {m.descricao && <p className="mt-1 max-w-2xl text-sm break-words text-ink-600">{m.descricao}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
            <span className="rounded-md bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-900">
              Período {m.turma.periodo}
            </span>
          </div>
        </div>
        {podeEditar && (
          <div className="flex flex-wrap gap-2 self-start lg:self-auto">
            <Botao variante="secundario" icone={<Pencil className="size-4" aria-hidden />} onClick={() => abrir('editar')}>
              Editar matéria
            </Botao>
            <Botao variante="perigo" icone={<Trash2 className="size-4" aria-hidden />} onClick={() => abrir('excluir')}>
              Excluir
            </Botao>
          </div>
        )}
      </header>

      <Abas abas={abas} ativa={aba} aoMudar={(id) => irPara(id)} rotulo="Seções da matéria" />

      <PainelAba id={aba}>
        {aba === 'materiais' && <PainelMateriais key={m.id} materia={m} podeEditar={podeEditar} />}
        {aba === 'aulas' && (
          <AbaAulas
            turmaId={m.turmaId}
            materiaId={m.id}
            podeEditar={podeEditar}
            aoAbrirAula={(aulaId) => irPara('materiais', { aula: aulaId })}
          />
        )}
      </PainelAba>

      {podeEditar && modal === 'editar' && (
        <ModalMateria key={chaveModal} aberto aoFechar={() => setModal(null)} turmaId={m.turmaId} materia={m} />
      )}
      {podeEditar && modal === 'excluir' && (
        <ModalExcluirMateria key={chaveModal} materia={m} aoFechar={() => setModal(null)} voltarPara={urlTurma} />
      )}
    </>
  )
}
