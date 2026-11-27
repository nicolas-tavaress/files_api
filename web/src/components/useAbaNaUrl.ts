import { useSearchParams } from 'react-router-dom'

/**
 * Aba ativa guardada em `?aba=`. A primeira aba da lista é a padrão e não aparece na URL.
 * `irPara` aceita parâmetros extras (ex.: `{ aula: id }`).
 */
export function useAbaNaUrl<Id extends string>(ids: readonly Id[]) {
  const [params, setParams] = useSearchParams()
  const bruto = params.get('aba')
  const aba: Id = ids.includes(bruto as Id) ? (bruto as Id) : ids[0]

  function irPara(nova: Id, extra?: Record<string, string>) {
    // Parte da URL real: o React Router aplica navegações em transição, e teclas
    // logo após um clique veriam parâmetros desatualizados.
    setParams(() => {
      const n = new URLSearchParams(window.location.search)
      if (nova === ids[0]) n.delete('aba')
      else n.set('aba', nova)
      for (const [k, v] of Object.entries(extra ?? {})) n.set(k, v)
      return n
    })
  }

  return [aba, irPara] as const
}
