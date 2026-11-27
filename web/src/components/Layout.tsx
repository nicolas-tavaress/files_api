import { BookOpen, LogOut, Menu, Presentation, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { DICA_BUSCA, useAtalhoBusca } from '../lib/atalhos'
import { BannerDemo } from './BannerDemo'
import { BuscaGlobal } from './BuscaGlobal'
import { Logo } from './Logo'
import { FOCO_NAV, NavTurmas } from './NavTurmas'
import { cx } from './ui'

const ROTULO_PAPEL = { PROFESSOR: 'Professor', ALUNO: 'Aluno' } as const

const classeItem = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    FOCO_NAV,
    isActive ? 'bg-white/10 text-white' : 'text-navy-100/75 hover:bg-white/5 hover:text-white',
  )

function BotaoBuscar({ aoAbrir }: { aoAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={aoAbrir}
      aria-keyshortcuts="Control+K Meta+K /"
      className={cx(
        'flex w-full items-center gap-3 rounded-lg bg-white/5 px-3 py-2 text-sm text-navy-100/75 ring-1 ring-white/10 transition-colors ring-inset hover:bg-white/10 hover:text-white',
        FOCO_NAV,
      )}
    >
      <Search className="size-4" aria-hidden />
      <span className="flex-1 text-left">Buscar</span>
      <kbd className="hidden rounded bg-white/10 px-1.5 lg:inline py-0.5 font-sans text-[0.6875rem] font-medium text-navy-100/80" aria-hidden>
        {DICA_BUSCA}
      </kbd>
    </button>
  )
}

function Navegacao({ aoNavegar, aoBuscar }: { aoNavegar?: () => void; aoBuscar: () => void }) {
  const { ehDemo } = useAuth()
  return (
    <nav aria-label="Principal" className="flex min-h-0 flex-1 flex-col gap-1">
      <div className="mb-3">
        <BotaoBuscar aoAbrir={aoBuscar} />
      </div>
      <NavLink to="/turmas" end onClick={aoNavegar} className={classeItem}>
        <BookOpen className="size-4" aria-hidden />
        Minhas turmas
      </NavLink>
      {/* Rolagem só na árvore: busca, atalhos e o bloco do usuário ficam sempre à vista. */}
      <div className="-mr-2 min-h-0 flex-initial overflow-y-auto overscroll-contain pr-2 pl-1 [scrollbar-color:rgb(255_255_255/0.18)_transparent] [scrollbar-width:thin]">
        <NavTurmas aoNavegar={aoNavegar} />
      </div>
      {!ehDemo && (
        <NavLink to="/apresentar" onClick={aoNavegar} className={cx(classeItem({ isActive: false }), 'mt-2')}>
          <Presentation className="size-4" aria-hidden />
          Modo apresentação
        </NavLink>
      )}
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
        className={cx('rounded-md p-1.5 text-navy-100/60 hover:bg-white/10 hover:text-white', FOCO_NAV)}
        aria-label="Sair"
        title="Sair"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}

/**
 * Ao trocar de página (pathname): volta ao topo e leva o foco ao h1 — ou ao <main>
 * enquanto a página carrega. Não mexe no foco no primeiro carregamento.
 */
function useFocoAoNavegar(main: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation()
  const anterior = useRef(pathname)

  useEffect(() => {
    if (anterior.current === pathname) return
    anterior.current = pathname
    const el = main.current
    if (!el) return
    window.scrollTo(0, 0)

    const focarTitulo = () => {
      const h1 = el.querySelector('h1')
      if (!h1) return false
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1')
      h1.focus({ preventScroll: true })
      return true
    }
    if (focarTitulo()) return
    el.focus({ preventScroll: true })
    // Página ainda carregando: quando o h1 aparecer, o foco vai para ele
    // (só se a pessoa não tiver mexido no foco nesse meio-tempo).
    const obs = new MutationObserver(() => {
      if (document.activeElement !== el) return obs.disconnect()
      if (focarTitulo()) obs.disconnect()
    })
    obs.observe(el, { childList: true, subtree: true })
    const limite = setTimeout(() => obs.disconnect(), 5000)
    return () => {
      obs.disconnect()
      clearTimeout(limite)
    }
  }, [pathname, main])
}

export function Layout() {
  const [menuAberto, setMenuAberto] = useState(false)
  const [buscaAberta, setBuscaAberta] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  // Navegou (inclusive pela busca): a gaveta do mobile fecha.
  const [caminhoVisto, setCaminhoVisto] = useState(pathname)
  if (caminhoVisto !== pathname) {
    setCaminhoVisto(pathname)
    setMenuAberto(false)
  }

  const abrirBusca = useCallback(() => {
    setMenuAberto(false)
    setBuscaAberta(true)
  }, [])
  const alternarBusca = useCallback(() => {
    setMenuAberto(false)
    setBuscaAberta((a) => !a)
  }, [])
  useAtalhoBusca(abrirBusca, alternarBusca)
  useFocoAoNavegar(mainRef)

  // Gaveta aberta: Esc fecha.
  useEffect(() => {
    if (!menuAberto) return
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAberto(false)
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [menuAberto])

  return (
    <div className="min-h-screen lg:pl-64">
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault()
          mainRef.current?.focus()
          mainRef.current?.scrollIntoView()
        }}
        className="sr-only z-50 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>

      {/* Barra lateral (desktop) */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 bg-navy-900 p-4 lg:flex">
        <Logo claro className="px-2 pt-2" />
        <Navegacao aoBuscar={abrirBusca} />
        <BlocoUsuario />
      </aside>

      {/* Barra superior (mobile) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 bg-navy-900 px-4 lg:hidden">
        <Logo claro />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={abrirBusca}
            className={cx('rounded-md p-2 text-white hover:bg-white/10', FOCO_NAV)}
            aria-label="Buscar"
            aria-keyshortcuts="Control+K Meta+K /"
          >
            <Search className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => setMenuAberto(true)}
            className={cx('rounded-md p-2 text-white hover:bg-white/10', FOCO_NAV)}
            aria-label="Abrir menu"
            aria-expanded={menuAberto}
          >
            <Menu className="size-5" />
          </button>
        </div>
      </header>

      {menuAberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMenuAberto(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col gap-6 bg-navy-900 p-4"
          >
            <div className="flex items-center justify-between">
              <Logo claro />
              <button
                type="button"
                autoFocus
                onClick={() => setMenuAberto(false)}
                className={cx('rounded-md p-2 text-white hover:bg-white/10', FOCO_NAV)}
                aria-label="Fechar menu"
              >
                <X className="size-5" />
              </button>
            </div>
            <Navegacao aoNavegar={() => setMenuAberto(false)} aoBuscar={abrirBusca} />
            <BlocoUsuario />
          </div>
        </div>
      )}

      <BannerDemo />
      <main
        id="conteudo"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-10"
      >
        <Outlet />
      </main>

      <BuscaGlobal aberto={buscaAberta} aoFechar={() => setBuscaAberta(false)} />
    </div>
  )
}
