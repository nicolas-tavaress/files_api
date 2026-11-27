import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Clock, GraduationCap, Presentation, SearchX } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { mensagemDeErro } from '../api/errors'
import type { Papel } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { formatarDuracaoCurta, useTempoRestante } from '../components/apresentacao/tempo'
import { Logo } from '../components/Logo'
import { useToast } from '../components/Toast'
import { CaixaErro, Carregando, cx } from '../components/ui'
import { useTituloPagina } from '../lib/useTituloPagina'

const OPCOES: { papel: Papel; titulo: string; descricao: string; icone: typeof Presentation }[] = [
  {
    papel: 'PROFESSOR',
    titulo: 'Professor',
    descricao: 'Crie turmas e aulas, publique slides, atividades e links.',
    icone: Presentation,
  },
  {
    papel: 'ALUNO',
    titulo: 'Aluno',
    descricao: 'Veja os materiais da turma organizados por aula e baixe o que precisar.',
    icone: GraduationCap,
  },
]

export default function SalaEntrar() {
  const { token = '' } = useParams()
  const { sessao, ehDemo, usuario, entrarSala } = useAuth()
  const navegar = useNavigate()
  const avisar = useToast()

  const sala = useQuery({
    queryKey: ['sala-entrar', token],
    queryFn: () => api.salas.obter(token),
    enabled: Boolean(token),
    staleTime: 0,
  })
  const restante = useTempoRestante(sala.data?.expiraEm)
  useTituloPagina('Entrar na sala')

  const entrar = useMutation({
    mutationFn: (papel: Papel) => entrarSala(token, papel),
    onSuccess: (s) => {
      avisar(`Você entrou como ${s.usuario.papel === 'PROFESSOR' ? 'professor' : 'aluno'} visitante`)
      navegar('/turmas', { replace: true })
    },
  })

  const valida = sala.data && !sala.data.encerrada && restante > 0
  const jaNestaSala = ehDemo && sessao?.demo?.salaToken === token
  const contaNormal = sessao && !ehDemo

  return (
    <div className="min-h-screen bg-cream-100">
      <header className="bg-navy-900 px-4 py-4">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <Logo claro />
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-navy-100">
            Modo apresentação
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-8 sm:py-12">
        {sala.isPending && token ? (
          <Carregando texto="Abrindo a sala…" />
        ) : !valida ? (
          <SalaIndisponivel />
        ) : (
          <>
            <h1 className="text-3xl leading-tight font-bold text-ink-900 sm:text-4xl">Bem-vindo ao AulaHub</h1>
            <p className="mt-3 text-base text-ink-600">
              Sem cadastro: explore o AulaHub como…
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-ink-400">
              <Clock className="size-3.5" aria-hidden />
              Sala aberta por mais {formatarDuracaoCurta(restante)}
            </p>

            {contaNormal && (
              <div
                role="note"
                className="mt-6 flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  Você está conectado como <strong className="font-semibold">{usuario?.nome}</strong>. Ao entrar na
                  sala, você sai da sua conta neste navegador. Depois é só entrar de novo.
                </p>
              </div>
            )}

            {jaNestaSala && (
              <p className="mt-6 rounded-xl bg-white p-4 text-sm text-ink-600 ring-1 ring-cream-200">
                Você já está nesta sala.{' '}
                <Link to="/turmas" className="font-medium text-navy-900 underline underline-offset-4">
                  Continuar de onde parou
                </Link>
              </p>
            )}

            {entrar.isError && (
              <div className="mt-6">
                <CaixaErro>{mensagemDeErro(entrar.error)}</CaixaErro>
              </div>
            )}

            <div className="mt-6 grid gap-4">
              {OPCOES.map(({ papel, titulo, descricao, icone: Icone }) => {
                const carregando = entrar.isPending && entrar.variables === papel
                return (
                  <button
                    key={papel}
                    type="button"
                    disabled={entrar.isPending}
                    onClick={() => entrar.mutate(papel)}
                    className={cx(
                      'group flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left ring-1 ring-cream-200 transition hover:ring-2 hover:ring-navy-900 disabled:cursor-wait disabled:opacity-70',
                      carregando && 'ring-2 ring-navy-900',
                    )}
                  >
                    <span
                      className={cx(
                        'flex size-14 shrink-0 items-center justify-center rounded-xl',
                        papel === 'PROFESSOR' ? 'bg-navy-900 text-white' : 'bg-brand-100 text-brand-600',
                      )}
                    >
                      <Icone className="size-7" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-xl font-semibold text-ink-900">{titulo}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-ink-600">{descricao}</span>
                    </span>
                    <ArrowRight
                      className={cx(
                        'size-5 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-navy-900',
                        carregando && 'animate-pulse',
                      )}
                      aria-hidden
                    />
                    <span className="sr-only">{carregando ? 'Entrando…' : ''}</span>
                  </button>
                )
              })}
            </div>

            <p className="mt-6 text-center text-xs leading-relaxed text-ink-400">
              Você pode trocar entre professor e aluno a qualquer momento. Os dados são de exemplo e somem quando a sala
              for encerrada.
            </p>
          </>
        )}
      </main>
    </div>
  )
}

function SalaIndisponivel() {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-cream-200">
      <span className="mb-4 flex size-14 items-center justify-center rounded-xl bg-cream-100 text-ink-400">
        <SearchX className="size-7" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold text-ink-900">Esta sala foi encerrada ou o link é inválido</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-600">
        Peça a quem está apresentando um novo QR code. Se você já usa o AulaHub, pode entrar com a sua conta.
      </p>
      <Link
        to="/login"
        className="mt-6 inline-flex h-10 items-center rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
      >
        Ir para o login
      </Link>
    </div>
  )
}
