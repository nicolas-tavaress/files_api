import { CheckCircle2, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { cx } from './ui'

interface Aviso {
  id: number
  texto: string
  tipo: 'sucesso' | 'erro'
}

const Ctx = createContext<((texto: string, tipo?: Aviso['tipo']) => void) | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'sucesso') => {
    const id = Date.now() + Math.random()
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3500)
  }, [])

  return (
    <Ctx.Provider value={avisar}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {avisos.map((a) => (
          <div
            key={a.id}
            className={cx(
              'pointer-events-auto flex max-w-md items-center gap-2 rounded-lg px-4 py-2.5 text-sm text-white shadow-lg',
              a.tipo === 'sucesso' ? 'bg-navy-900' : 'bg-red-700',
            )}
          >
            {a.tipo === 'sucesso' ? <CheckCircle2 className="size-4 text-brand-400" /> : <XCircle className="size-4" />}
            {a.texto}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

/** `const avisar = useToast(); avisar('Material publicado')` */
export function useToast() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useToast fora do ToastProvider')
  return c
}
