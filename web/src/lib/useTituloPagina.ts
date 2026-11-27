import { useEffect } from 'react'

const MARCA = 'AulaHub'

/** Define o título da aba: "<titulo> — AulaHub". Sem título, só "AulaHub". */
export function useTituloPagina(titulo?: string | null) {
  useEffect(() => {
    document.title = titulo ? `${titulo} — ${MARCA}` : MARCA
  }, [titulo])
}
