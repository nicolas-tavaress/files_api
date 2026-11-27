import { useCallback, useSyncExternalStore } from 'react'
import { useAuth } from '../auth/AuthProvider'

/** Item visitado recentemente, para "Continuar de onde parou". */
export interface ItemRecente {
  tipo: 'MATERIA' | 'MATERIAL'
  id: string
  titulo: string
  /** Onde está: "ADS-3A Noturno" ou "ADS-3A Noturno › Banco de Dados II". */
  caminho: string
  /** ISO 8601. */
  visitadoEm: string
}

const MAXIMO = 4
const EVENTO = 'aulahub:recentes-mudou'
const VAZIO: ItemRecente[] = []

/** Separa por usuário e, em sessões de apresentação, também pela sala. */
function chaveDe(usuarioId: string, salaToken?: string) {
  return `aulahub:recentes:${usuarioId}${salaToken ? `:sala:${salaToken}` : ''}`
}

// Cache por chave para o useSyncExternalStore devolver a mesma referência.
const cache = new Map<string, { bruto: string | null; itens: ItemRecente[] }>()

function ler(chave: string): ItemRecente[] {
  let bruto: string | null = null
  try {
    bruto = localStorage.getItem(chave)
  } catch {
    return VAZIO
  }
  const c = cache.get(chave)
  if (c && c.bruto === bruto) return c.itens
  let itens: ItemRecente[] = VAZIO
  try {
    const v: unknown = bruto ? JSON.parse(bruto) : []
    if (Array.isArray(v)) {
      itens = v.filter(
        (i): i is ItemRecente =>
          !!i && (i.tipo === 'MATERIA' || i.tipo === 'MATERIAL') && typeof i.id === 'string' && typeof i.titulo === 'string',
      )
    }
  } catch {
    itens = VAZIO
  }
  cache.set(chave, { bruto, itens })
  return itens
}

function gravar(chave: string, itens: ItemRecente[]) {
  try {
    localStorage.setItem(chave, JSON.stringify(itens))
  } catch {
    // Armazenamento cheio ou bloqueado: a lista só não é lembrada.
  }
  window.dispatchEvent(new Event(EVENTO))
}

function assinar(aoMudar: () => void) {
  window.addEventListener(EVENTO, aoMudar)
  window.addEventListener('storage', aoMudar)
  return () => {
    window.removeEventListener(EVENTO, aoMudar)
    window.removeEventListener('storage', aoMudar)
  }
}

/** Lista de visitados recentes da sessão atual, mais as operações sobre ela. */
export function useRecentes() {
  const { sessao } = useAuth()
  const chave = sessao ? chaveDe(sessao.usuario.id, sessao.demo?.salaToken) : null
  const itens = useSyncExternalStore(assinar, () => (chave ? ler(chave) : VAZIO))

  const registrar = useCallback(
    (item: Omit<ItemRecente, 'visitadoEm'>) => {
      if (!chave) return
      const atual = ler(chave)
      const novo = { ...item, visitadoEm: new Date().toISOString() }
      const resto = atual.filter((i) => !(i.tipo === item.tipo && i.id === item.id))
      gravar(chave, [novo, ...resto].slice(0, MAXIMO))
    },
    [chave],
  )

  const remover = useCallback(
    (tipo: ItemRecente['tipo'], id: string) => {
      if (!chave) return
      const atual = ler(chave)
      if (!atual.some((i) => i.tipo === tipo && i.id === id)) return
      gravar(chave, atual.filter((i) => !(i.tipo === tipo && i.id === id)))
    },
    [chave],
  )

  return { itens, registrar, remover }
}
