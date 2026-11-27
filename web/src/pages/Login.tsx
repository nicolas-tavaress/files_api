import { ArrowRight, Presentation } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { FormCadastro } from '../components/auth/FormCadastro'
import { FormLogin } from '../components/auth/FormLogin'
import { SeletorAcesso, type ModoAcesso } from '../components/auth/SeletorAcesso'
import { PainelMarca } from '../components/apresentacao/PainelMarca'
import { Logo } from '../components/Logo'
import { useTituloPagina } from '../lib/useTituloPagina'

const TEXTOS: Record<ModoAcesso, { titulo: string; subtitulo: string; rota: string }> = {
  entrar: { titulo: 'Entrar', subtitulo: 'Acesse suas turmas e materiais.', rota: '/login' },
  cadastrar: { titulo: 'Criar conta', subtitulo: 'Leva menos de um minuto.', rota: '/cadastro' },
}

/** Tela de acesso: Entrar e Cadastrar no mesmo lugar, trocados pelo seletor (/login e /cadastro). */
export default function Login() {
  const local = useLocation()
  const navegar = useNavigate()
  const modo: ModoAcesso = local.pathname === '/cadastro' ? 'cadastrar' : 'entrar'
  const texto = TEXTOS[modo]
  useTituloPagina(texto.titulo)
  // Compartilhado entre os formulários: o email digitado sobrevive à troca de aba.
  const [email, setEmail] = useState('')

  function mudar(m: ModoAcesso) {
    if (m !== modo) navegar(TEXTOS[m].rota, { replace: true, state: local.state })
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <PainelMarca />

      <main className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <Logo className="mb-8 lg:hidden" />
          <h1 className="sr-only">{texto.titulo}</h1>

          <SeletorAcesso modo={modo} aoMudar={mudar} />
          <p className="mt-4 text-sm text-ink-600">{texto.subtitulo}</p>

          <div className="mt-6">
            {modo === 'entrar' ? (
              <FormLogin email={email} setEmail={setEmail} />
            ) : (
              <FormCadastro email={email} setEmail={setEmail} />
            )}
          </div>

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

          {import.meta.env.DEV && modo === 'entrar' && (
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
