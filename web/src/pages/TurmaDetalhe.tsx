import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, GraduationCap, Pencil, SearchX, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { ApiError, mensagemDeErro } from '../api/errors'
import { useAuth } from '../auth/AuthProvider'
import { Abas, PainelAba, type DefAba } from '../components/Abas'
import { useAbaNaUrl } from '../components/useAbaNaUrl'
import { AbaMaterias } from '../components/materias/AbaMaterias'
import { Voltar } from '../components/Voltar'
import { AbaPessoas } from '../components/turmas/AbaPessoas'
import { CartaoConvite } from '../components/turmas/CartaoConvite'
import { nomesProfessores } from '../components/turmas/CartaoTurma'
import { ModalTurma } from '../components/turmas/ModalTurma'
import { Botao, CaixaErro, Carregando, Vazio } from '../components/ui'
import { useTituloPagina } from '../lib/useTituloPagina'

const IDS_ABAS = ['materias', 'pessoas'] as const
type IdAba = (typeof IDS_ABAS)[number]

export default function TurmaDetalhe() {
  const { turmaId = '' } = useParams()
  const { ehProfessor } = useAuth()
  const [aba, irPara] = useAbaNaUrl(IDS_ABAS)
  const [editando, setEditando] = useState(false)
  const [chaveModal, setChaveModal] = useState(0)

  const turma = useQuery({
    queryKey: ['turma', turmaId],
    queryFn: () => api.turmas.obter(turmaId),
    retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
  })

  const naoEncontrada = turma.error instanceof ApiError && turma.error.status === 404
  useTituloPagina(turma.data?.nome ?? (naoEncontrada ? 'Turma não encontrada' : 'Turma'))

  if (turma.isPending) return <Carregando texto="Carregando turma…" />

  if (turma.isError) {
    if (turma.error instanceof ApiError && turma.error.status === 404) {
      return (
        <div className="py-8">
          <Vazio
            icone={<SearchX className="size-8" aria-hidden />}
            titulo="Turma não encontrada"
            descricao="Ela pode ter sido removida, ou você não faz parte desta turma."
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
        Não foi possível carregar a turma. {mensagemDeErro(turma.error)}{' '}
        <button type="button" className="font-medium underline" onClick={() => turma.refetch()}>
          Tentar de novo
        </button>
      </CaixaErro>
    )
  }

  const t = turma.data
  const podeEditar = ehProfessor && Boolean(t.codigoConvite)
  const abas: DefAba<IdAba>[] = [
    { id: 'materias', rotulo: 'Matérias', icone: BookOpen, contador: t.totalMaterias },
    { id: 'pessoas', rotulo: 'Pessoas', icone: Users, contador: t.professores.length + t.totalAlunos },
  ]

  return (
    <>
      <Voltar para="/turmas" rotulo="Minhas turmas" />

      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold tracking-[0.14em] text-brand-600 uppercase">Turma</p>
          <h1 className="text-2xl font-semibold break-words text-ink-900 sm:text-3xl">{t.nome}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
            <span className="rounded-md bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-900">
              Período {t.periodo}
            </span>
            <span className="inline-flex min-w-0 items-start gap-1.5">
              <GraduationCap className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <span className="min-w-0 break-words">{nomesProfessores(t)}</span>
            </span>
          </div>
        </div>
        {podeEditar && (
          <Botao
            variante="secundario"
            icone={<Pencil className="size-4" aria-hidden />}
            onClick={() => {
              setChaveModal((k) => k + 1)
              setEditando(true)
            }}
            className="self-start lg:self-auto"
          >
            Editar turma
          </Botao>
        )}
      </header>

      {podeEditar && t.codigoConvite && (
        <div className="mb-6">
          <CartaoConvite codigo={t.codigoConvite} />
        </div>
      )}

      <Abas abas={abas} ativa={aba} aoMudar={(id) => irPara(id)} rotulo="Seções da turma" />

      <PainelAba id={aba}>
        {aba === 'materias' && <AbaMaterias turmaId={t.id} podeEditar={podeEditar} />}
        {aba === 'pessoas' && <AbaPessoas turma={t} />}
      </PainelAba>

      {podeEditar && (
        <ModalTurma key={chaveModal} aberto={editando} aoFechar={() => setEditando(false)} turma={t} />
      )}
    </>
  )
}
