import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { CadastroInput, Papel, Sessao, Usuario } from '../api/types'

interface AuthContexto {
  sessao: Sessao | null
  usuario: Usuario | null
  /** true quando a sessão veio de um link/QR do modo apresentação. */
  ehDemo: boolean
  ehProfessor: boolean
  login(email: string, senha: string): Promise<Sessao>
  cadastrar(input: CadastroInput): Promise<Sessao>
  logout(): Promise<void>
  entrarSala(token: string, papel: Papel): Promise<Sessao>
  trocarPapelDemo(papel: Papel): Promise<Sessao>
  /** Relê a sessão salva (ex.: após erro 401). */
  sincronizar(): void
}

const Ctx = createContext<AuthContexto | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(() => api.auth.sessaoAtual())
  const qc = useQueryClient()

  // Ao trocar de usuário/espaço, nenhum dado em cache pode vazar para a nova sessão.
  const aplicar = useCallback(
    (s: Sessao | null) => {
      qc.clear()
      setSessao(s)
      return s
    },
    [qc],
  )

  useEffect(() => {
    const aoExpirar = () => {
      const atual = api.auth.sessaoAtual()
      setSessao((anterior) => {
        if (atual?.token === anterior?.token) return anterior
        qc.clear()
        return atual
      })
    }
    // Outra aba fez login/logout ou encerrou a sala: acompanha a sessão salva.
    const aoMudarStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith('aulahub:')) aoExpirar()
    }
    window.addEventListener('aulahub:sessao-expirada', aoExpirar)
    window.addEventListener('storage', aoMudarStorage)
    return () => {
      window.removeEventListener('aulahub:sessao-expirada', aoExpirar)
      window.removeEventListener('storage', aoMudarStorage)
    }
  }, [qc])

  const valor = useMemo<AuthContexto>(
    () => ({
      sessao,
      usuario: sessao?.usuario ?? null,
      ehDemo: Boolean(sessao?.demo),
      ehProfessor: sessao?.usuario.papel === 'PROFESSOR',
      login: async (email, senha) => aplicar(await api.auth.login(email, senha))!,
      cadastrar: async (input) => aplicar(await api.auth.cadastrar(input))!,
      logout: async () => {
        await api.auth.logout()
        aplicar(null)
      },
      entrarSala: async (token, papel) => aplicar(await api.auth.entrarSala(token, papel))!,
      trocarPapelDemo: async (papel) => aplicar(await api.auth.trocarPapelDemo(papel))!,
      sincronizar: () => {
        const atual = api.auth.sessaoAtual()
        if (atual?.token !== sessao?.token) aplicar(atual)
      },
    }),
    [sessao, aplicar],
  )

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useAuth(): AuthContexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}
