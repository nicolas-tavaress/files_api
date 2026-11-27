import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export function RotaProtegida() {
  const { sessao } = useAuth()
  const local = useLocation()
  if (!sessao) return <Navigate to="/login" replace state={{ de: local.pathname }} />
  return <Outlet />
}

/** Para /login e /cadastro: quem já está logado vai direto para as turmas. */
export function SomenteDeslogado() {
  const { sessao } = useAuth()
  if (sessao) return <Navigate to="/turmas" replace />
  return <Outlet />
}
