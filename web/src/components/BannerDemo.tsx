// Faixa exibida no topo quando a sessão é do modo apresentação.
import { useMutation } from '@tanstack/react-query'
import { Clock, Presentation, Repeat } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { mensagemDeErro } from '../api/errors'
import type { Papel } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { formatarDuracaoCurta, useTempoRestante } from './apresentacao/tempo'
import { useToast } from './Toast'

const NOME: Record<Papel, string> = { PROFESSOR: 'Professor', ALUNO: 'Aluno' }

export function BannerDemo() {
  const { ehDemo, sessao, usuario, trocarPapelDemo, sincronizar } = useAuth()
  const navegar = useNavigate()
  const avisar = useToast()
  const restante = useTempoRestante(sessao?.demo?.expiraEm)

  // Sala venceu com a página aberta: relê a sessão (que deixa de valer) e volta ao login.
  useEffect(() => {
    if (ehDemo && restante === 0) sincronizar()
  }, [ehDemo, restante, sincronizar])

  const papelAtual = usuario?.papel ?? 'ALUNO'
  const outro: Papel = papelAtual === 'PROFESSOR' ? 'ALUNO' : 'PROFESSOR'

  const trocar = useMutation({
    mutationFn: () => trocarPapelDemo(outro),
    onSuccess: (s) => {
      navegar('/turmas')
      avisar(`Agora você está como ${NOME[s.usuario.papel]} visitante`)
    },
    onError: (err) => avisar(mensagemDeErro(err), 'erro'),
  })

  if (!ehDemo) return null

  return (
    <div className="bg-brand-600 text-white" role="region" aria-label="Modo apresentação">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <Presentation className="hidden size-4 shrink-0 sm:block" aria-hidden />
        <p className="min-w-0 flex-1 text-xs leading-snug sm:text-sm">
          <span className="font-semibold">Modo apresentação</span>
          <span className="opacity-80"> · </span>
          você está como <span className="font-semibold">{NOME[papelAtual]} visitante</span>
          <span className="hidden md:inline">
            <span className="opacity-80"> · </span>os dados somem quando a sala for encerrada
          </span>
          <span className="block items-center gap-1 opacity-90 sm:ml-2 sm:inline-flex">
            <Clock className="mr-1 inline size-3 align-[-1px] sm:mr-0" aria-hidden />
            <span className="sr-only">Tempo restante: </span>
            {formatarDuracaoCurta(restante)}
          </span>
        </p>
        <button
          type="button"
          onClick={() => trocar.mutate()}
          disabled={trocar.isPending}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1.5 text-xs font-medium ring-1 ring-white/30 ring-inset transition-colors hover:bg-white/25 focus-visible:outline-white disabled:opacity-60 sm:text-sm"
        >
          <Repeat className="size-3.5" aria-hidden />
          Trocar para {NOME[outro]}
        </button>
      </div>
    </div>
  )
}
