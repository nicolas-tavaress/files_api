import { BookOpen, LogOut, Menu, Presentation, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { BannerDemo } from './BannerDemo'
import { Logo } from './Logo'
import { cx } from './ui'

const ROTULO_PAPEL = { PROFESSOR: 'Professor', ALUNO: 'Aluno' } as const

function Navegacao({ aoNavegar }: { aoNavegar?: () => void }) {
  const { ehDemo } = useAuth()
  const itens = [
    { para: '/turmas', rotulo: 'Minhas turmas', icone: BookOpen },
    ...(ehDemo ? [] : [{ para: '/apresentar', rotulo: 'Modo apresentação', icone: Presentation }]),
  ]
  return (
    <nav className="space-y-1">
      {itens.map(({ para, rotulo, icone: Icone }) => (
        <NavLink
          key={para}
          to={para}
          onClick={aoNavegar}
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-white/10 text-white' : 'text-navy-100/75 hover:bg-white/5 hover:text-white',
            )
          }
        >
          <Icone className="size-4" aria-hidden />
          {rotulo}
        </NavLink>
      ))}
    </nav>
  )
}

function BlocoUsuario() {
  const { usuario, logout, ehDemo } = useAuth()
  const navegar = useNavigate()
  if (!usuario) return null
  return (
    <div className="flex items-center gap-3 rounded-lg bg-white/5 p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-semibold text-white">
        {usuario.nome
          .split(' ')
          .map((p) => p[0])
          .slice(0, 2)
          .join('')}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{usuario.nome}</p>
        <p className="truncate text-xs text-navy-100/60">
          {ROTULO_PAPEL[usuario.papel]}
          {ehDemo && ' · visitante'}
        </p>
      </div>
      <button
        type="button"
        onClick={async () => {
          await logout()
          navegar('/login')
        }}
        className="rounded-md p-1.5 text-navy-100/60 hover:bg-white/10 hover:text-white"
        aria-label="Sair"
        title="Sair"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}

export function Layout() {
  const [menuAberto, setMenuAberto] = useState(false)

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Barra lateral (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 bg-navy-900 p-4 lg:flex">
        <Logo claro className="px-2 pt-2" />
        <div className="flex-1">
          <Navegacao />
        </div>
        <BlocoUsuario />
      </aside>

      {/* Barra superior (mobile) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy-900 px-4 lg:hidden">
        <Logo claro />
        <button
          type="button"
          onClick={() => setMenuAberto(true)}
          className="rounded-md p-2 text-white hover:bg-white/10"
          aria-label="Abrir menu"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {menuAberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMenuAberto(false)} />
          <div className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col gap-6 bg-navy-900 p-4">
            <div className="flex items-center justify-between">
              <Logo claro />
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                className="rounded-md p-2 text-white hover:bg-white/10"
                aria-label="Fechar menu"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1">
              <Navegacao aoNavegar={() => setMenuAberto(false)} />
            </div>
            <BlocoUsuario />
          </div>
        </div>
      )}

      <BannerDemo />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <Outlet />
      </main>
    </div>
  )
}
