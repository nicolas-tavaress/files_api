import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Presentation } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { mensagemDeErro } from '../api/errors'
import { useAuth } from '../auth/AuthProvider'
import { PainelMarca } from '../components/apresentacao/PainelMarca'
import { Logo } from '../components/Logo'
import { Botao, CaixaErro, Campo, Input } from '../components/ui'

export default function Login() {
  const { login } = useAuth()
  const navegar = useNavigate()
  const local = useLocation()
  const destino = (local.state as { de?: string } | null)?.de ?? '/turmas'

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')

  const entrar = useMutation({
    mutationFn: () => login(email, senha),
    onSuccess: () => navegar(destino, { replace: true }),
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    entrar.mutate()
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <PainelMarca />

      <main className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-8 lg:hidden" />
          <h1 className="text-2xl font-semibold sm:text-3xl">Entrar</h1>
          <p className="mt-1 text-sm text-ink-600">Acesse suas turmas e materiais.</p>

          <form onSubmit={enviar} className="mt-8 space-y-4" noValidate>
            {entrar.isError && <CaixaErro>{mensagemDeErro(entrar.error)}</CaixaErro>}
            <Campo rotulo="Email" htmlFor="login-email">
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@escola.edu.br"
              />
            </Campo>
            <Campo rotulo="Senha" htmlFor="login-senha">
              <Input
                id="login-senha"
                type="password"
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </Campo>
            <Botao type="submit" tamanho="lg" className="w-full" carregando={entrar.isPending}>
              Entrar
            </Botao>
          </form>

          <p className="mt-6 text-center text-sm text-ink-600">
            Ainda não tem conta?{' '}
            <Link to="/cadastro" className="font-medium text-navy-900 underline-offset-4 hover:underline">
              Criar conta
            </Link>
          </p>

          <Link
            to="/apresentar"
            className="group mt-10 flex items-center gap-3 rounded-xl bg-brand-100 p-4 ring-1 ring-brand-400/40 transition-colors hover:bg-brand-100/70"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-500 text-white">
              <Presentation className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink-900">Vai apresentar o AulaHub?</span>
              <span className="block text-xs text-ink-600">Gere uma sala de demonstração com QR code, sem cadastro.</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-brand-600 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>

          {import.meta.env.DEV && (
            <p className="mt-6 rounded-lg border border-dashed border-cream-200 px-3 py-2 text-xs leading-relaxed text-ink-400">
              Contas de teste: <span className="font-mono">prof@aulahub.dev</span> ·{' '}
              <span className="font-mono">aluno@aulahub.dev</span> — senha <span className="font-mono">aulahub123</span>
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
