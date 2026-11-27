// [Subagent A] Faixa exibida no topo quando a sessão é do modo apresentação.
import { useAuth } from '../auth/AuthProvider'

export function BannerDemo() {
  const { ehDemo } = useAuth()
  if (!ehDemo) return null
  return <div className="bg-brand-500 px-4 py-2 text-center text-sm text-white">Modo apresentação</div>
}
