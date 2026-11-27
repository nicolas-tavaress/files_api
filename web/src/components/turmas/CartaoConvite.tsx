import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useToast } from '../Toast'
import { Botao, Cartao } from '../ui'

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Fallback para contextos sem Clipboard API (ex.: http em rede local).
    const area = document.createElement('textarea')
    area.value = texto
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

export function CartaoConvite({ codigo }: { codigo: string }) {
  const avisar = useToast()
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    if (!copiado) return
    const t = setTimeout(() => setCopiado(false), 2000)
    return () => clearTimeout(t)
  }, [copiado])

  return (
    <Cartao className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-[0.14em] text-brand-600 uppercase">Código de convite</p>
        <p
          className="mt-1 font-mono text-3xl font-semibold tracking-[0.3em] text-navy-900 select-all"
          aria-label={`Código de convite: ${codigo.split('').join(' ')}`}
        >
          {codigo}
        </p>
        <p className="mt-1 text-xs text-ink-600">Os alunos usam este código em “Entrar com código”.</p>
      </div>
      <Botao
        variante="secundario"
        icone={copiado ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        onClick={async () => {
          const ok = await copiarTexto(codigo)
          if (ok) {
            setCopiado(true)
            avisar('Código copiado')
          } else avisar('Não foi possível copiar o código', 'erro')
        }}
        className="self-start sm:self-auto"
      >
        {copiado ? 'Copiado' : 'Copiar código'}
      </Botao>
    </Cartao>
  )
}
