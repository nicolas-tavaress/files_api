import { modoApi } from '../../api/client'
import { useEffect, useState } from 'react'

/** Milissegundos que faltam até `expiraEm`, atualizado a cada segundo (nunca negativo). */
export function useTempoRestante(expiraEm: string | undefined): number {
  const alvo = expiraEm ? new Date(expiraEm).getTime() : 0
  const [agora, setAgora] = useState(() => Date.now())

  useEffect(() => {
    if (!alvo) return
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [alvo])

  return alvo ? Math.max(0, alvo - agora) : 0
}

const doisDigitos = (n: number) => String(n).padStart(2, '0')

/** 2:05:09 ou 05:09 */
export function formatarRelogio(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${doisDigitos(m)}:${doisDigitos(s)}` : `${doisDigitos(m)}:${doisDigitos(s)}`
}

/** "2 h 05 min", "12 min", "menos de 1 min" */
export function formatarDuracaoCurta(ms: number): string {
  const min = Math.floor(ms / 60000)
  if (min < 1) return 'menos de 1 min'
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return `${h} h ${doisDigitos(m)} min`
}

function origemPublica(): string {
  return (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/+$/, '')
}

export function linkDaSala(token: string): string {
  return `${origemPublica()}/sala/${token}`
}

/**
 * Aviso para o apresentador quando o QR não vai funcionar em outros aparelhos:
 * no modo mock (dados só neste navegador) ou com o link apontando para localhost.
 */
export function avisoDoLink(): string | null {
  if (modoApi === 'mock') {
    return 'Modo offline: os dados ficam neste navegador, então o link só abre aqui mesmo.'
  }
  const host = new URL(origemPublica()).hostname
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') {
    return 'O link aponta para localhost e não abre no celular. Abra esta página pelo endereço de rede do computador (o "Network" que o Vite mostra, ex.: http://192.168.0.10:5173) e gere a sala de novo.'
  }
  return null
}

const CHAVE_SALA_ATIVA = 'aulahub:apresentacao:sala-ativa'

export const salaAtivaSalva = {
  ler(): string | null {
    try {
      return localStorage.getItem(CHAVE_SALA_ATIVA)
    } catch {
      return null
    }
  },
  gravar(token: string | null) {
    try {
      if (token) localStorage.setItem(CHAVE_SALA_ATIVA, token)
      else localStorage.removeItem(CHAVE_SALA_ATIVA)
    } catch {
      // armazenamento indisponível: a sala só se perde ao recarregar
    }
  },
}
