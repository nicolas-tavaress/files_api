import { Loader2 } from 'lucide-react'
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

// ---------- Botão ----------
type Variante = 'primario' | 'destaque' | 'secundario' | 'fantasma' | 'perigo'
type Tamanho = 'sm' | 'md' | 'lg'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-navy-900 text-white hover:bg-navy-800 disabled:bg-navy-700/60',
  destaque: 'bg-brand-500 text-white hover:bg-brand-600 disabled:bg-brand-400',
  secundario: 'bg-white text-ink-900 ring-1 ring-inset ring-cream-200 hover:bg-cream-50',
  fantasma: 'text-ink-600 hover:bg-cream-200/60 hover:text-ink-900',
  perigo: 'bg-white text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-50',
}
const TAMANHOS: Record<Tamanho, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
}

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamanho?: Tamanho
  carregando?: boolean
  icone?: ReactNode
}

export const Botao = forwardRef<HTMLButtonElement, BotaoProps>(function Botao(
  { variante = 'primario', tamanho = 'md', carregando, icone, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || carregando}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-colors disabled:cursor-not-allowed',
        VARIANTES[variante],
        TAMANHOS[tamanho],
        className,
      )}
      {...rest}
    >
      {carregando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icone}
      {children}
    </button>
  )
})

// ---------- Campos ----------
const baseCampo =
  'w-full rounded-lg border border-cream-200 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/15 disabled:bg-cream-100'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(baseCampo, 'h-10', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(baseCampo, 'min-h-24 py-2', className)} {...rest} />
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...rest },
  ref,
) {
  return <select ref={ref} className={cx(baseCampo, 'h-10 pr-8', className)} {...rest} />
})

export function Campo({
  rotulo,
  htmlFor,
  erro,
  dica,
  children,
  className,
}: {
  rotulo: string
  htmlFor?: string
  erro?: string | null
  dica?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cx('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink-900">
        {rotulo}
      </label>
      {children}
      {erro ? (
        <p className="text-xs text-red-700">{erro}</p>
      ) : dica ? (
        <p className="text-xs text-ink-400">{dica}</p>
      ) : null}
    </div>
  )
}

// ---------- Selo ----------
type CorSelo = 'neutro' | 'navy' | 'brand' | 'verde' | 'amarelo' | 'vermelho'
const CORES_SELO: Record<CorSelo, string> = {
  neutro: 'bg-cream-200/70 text-ink-600',
  navy: 'bg-navy-100 text-navy-900',
  brand: 'bg-brand-100 text-brand-600',
  verde: 'bg-emerald-50 text-emerald-700',
  amarelo: 'bg-amber-50 text-amber-700',
  vermelho: 'bg-red-50 text-red-700',
}

export function Selo({ cor = 'neutro', children, className }: { cor?: CorSelo; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        CORES_SELO[cor],
        className,
      )}
    >
      {children}
    </span>
  )
}

// ---------- Cartão ----------
export function Cartao({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-xl bg-white ring-1 ring-cream-200', className)}>{children}</div>
}

// ---------- Estados ----------
export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {texto}
    </div>
  )
}

export function Vazio({
  icone,
  titulo,
  descricao,
  acao,
}: {
  icone?: ReactNode
  titulo: string
  descricao?: string
  acao?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-cream-200 bg-cream-50 px-6 py-12 text-center">
      {icone && <div className="mb-3 text-ink-400">{icone}</div>}
      <p className="font-display text-base font-semibold text-ink-900">{titulo}</p>
      {descricao && <p className="mt-1 max-w-sm text-sm text-ink-600">{descricao}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  )
}

export function CaixaErro({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
      {children}
    </div>
  )
}

// ---------- Cabeçalho de página ----------
export function CabecalhoPagina({
  titulo,
  sobretitulo,
  descricao,
  acoes,
}: {
  titulo: ReactNode
  sobretitulo?: ReactNode
  descricao?: ReactNode
  acoes?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {sobretitulo && (
          <p className="mb-1 text-xs font-semibold tracking-[0.14em] text-brand-600 uppercase">{sobretitulo}</p>
        )}
        <h1 className="text-2xl font-semibold text-ink-900 sm:text-3xl">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-ink-600">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}
