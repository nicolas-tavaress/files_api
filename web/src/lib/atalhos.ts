import { useEffect } from 'react'

export const ehMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)

/** Dica do atalho da busca: "⌘ K" no Mac, "Ctrl K" nos demais. */
export const DICA_BUSCA = ehMac ? '⌘ K' : 'Ctrl K'

function emCampoDeTexto(alvo: EventTarget | null) {
  if (!(alvo instanceof HTMLElement)) return false
  if (alvo.isContentEditable) return true
  const tag = alvo.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag !== 'INPUT') return false
  const tipo = (alvo as HTMLInputElement).type
  return !['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'range', 'color'].includes(tipo)
}

/** Ctrl/⌘+K alterna a busca; "/" abre (fora de campos de texto e sem outro diálogo aberto). */
export function useAtalhoBusca(abrir: () => void, alternar: () => void) {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        const dialogo = document.querySelector('dialog[open]')
        if (dialogo && !dialogo.hasAttribute('data-busca')) return
        e.preventDefault()
        alternar()
        return
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (emCampoDeTexto(e.target) || document.querySelector('dialog[open]')) return
        e.preventDefault()
        abrir()
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [abrir, alternar])
}
