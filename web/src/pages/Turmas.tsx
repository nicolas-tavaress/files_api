import { useQuery } from '@tanstack/react-query'
import { BookOpen, KeyRound, Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { mensagemDeErro } from '../api/errors'
import { useAuth } from '../auth/AuthProvider'
import { ContinuarDeOndeParou } from '../components/ContinuarDeOndeParou'
import { CartaoTurma } from '../components/turmas/CartaoTurma'
import { ModalEntrarCodigo } from '../components/turmas/ModalEntrarCodigo'
import { ModalTurma } from '../components/turmas/ModalTurma'
import { Botao, CabecalhoPagina, CaixaErro, Carregando, Vazio } from '../components/ui'
import { useTituloPagina } from '../lib/useTituloPagina'

export default function Turmas() {
  const { ehProfessor } = useAuth()
  const navegar = useNavigate()
  const [modalAberto, setModalAberto] = useState(false)
  // Muda a cada abertura para o formulário começar limpo.
  const [chaveModal, setChaveModal] = useState(0)

  const turmas = useQuery({ queryKey: ['turmas'], queryFn: () => api.turmas.listar() })
  useTituloPagina('Minhas turmas')

  const abrir = () => {
    setChaveModal((k) => k + 1)
    setModalAberto(true)
  }

  const periodos = [...new Set((turmas.data ?? []).map((t) => t.periodo))].sort().reverse()
  const sobretitulo = periodos.length ? `Período ${periodos.join(' · ')}` : 'Turmas'

  const acao = ehProfessor ? (
    <Botao icone={<Plus className="size-4" aria-hidden />} onClick={abrir}>
      Nova turma
    </Botao>
  ) : (
    <Botao icone={<KeyRound className="size-4" aria-hidden />} onClick={abrir}>
      Entrar com código
    </Botao>
  )

  return (
    <>
      <CabecalhoPagina
        sobretitulo={sobretitulo}
        titulo="Minhas turmas"
        descricao={
          ehProfessor
            ? 'Turmas em que você leciona. Compartilhe o código de convite com seus alunos.'
            : 'Turmas em que você está matriculado.'
        }
        acoes={acao}
      />

      <ContinuarDeOndeParou />

      {turmas.isPending ? (
        <Carregando texto="Carregando turmas…" />
      ) : turmas.isError ? (
        <CaixaErro>
          Não foi possível carregar suas turmas. {mensagemDeErro(turmas.error)}{' '}
          <button type="button" className="font-medium underline" onClick={() => turmas.refetch()}>
            Tentar de novo
          </button>
        </CaixaErro>
      ) : turmas.data.length === 0 ? (
        ehProfessor ? (
          <Vazio
            icone={<BookOpen className="size-8" aria-hidden />}
            titulo="Você ainda não tem turmas"
            descricao="Crie sua primeira turma para organizar aulas e materiais e convidar seus alunos."
            acao={acao}
          />
        ) : (
          <Vazio
            icone={<KeyRound className="size-8" aria-hidden />}
            titulo="Você ainda não está em nenhuma turma"
            descricao="Peça o código de convite ao seu professor e entre na turma para ver as aulas e os materiais."
            acao={acao}
          />
        )
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {turmas.data.map((t) => (
            <li key={t.id}>
              <CartaoTurma turma={t} />
            </li>
          ))}
        </ul>
      )}

      {ehProfessor ? (
        <ModalTurma
          key={chaveModal}
          aberto={modalAberto}
          aoFechar={() => setModalAberto(false)}
          aoSalvar={(t) => navegar(`/turmas/${t.id}`)}
        />
      ) : (
        <ModalEntrarCodigo
          key={chaveModal}
          aberto={modalAberto}
          aoFechar={() => setModalAberto(false)}
          aoEntrar={(t) => navegar(`/turmas/${t.id}`)}
        />
      )}
    </>
  )
}
