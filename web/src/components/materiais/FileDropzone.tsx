import { CircleAlert, CloudUpload, X } from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { ACCEPT_ARQUIVOS, MAX_ARQUIVOS_POR_ENVIO, formatarBytes, validarArquivo } from '../../lib/arquivos'
import { cx } from '../ui'
import { IconeArquivo } from './IconeArquivo'

interface Recusado {
  nome: string
  motivo: string
}

/**
 * Área de envio controlada: arrastar e soltar ou clicar (teclado: Enter/Espaço).
 * Valida cada arquivo e mostra o motivo dos recusados.
 */
export function FileDropzone({
  arquivos,
  aoMudar,
  erro,
  desabilitado,
  rotulo = 'Arquivos',
}: {
  arquivos: File[]
  aoMudar: (arquivos: File[]) => void
  erro?: string | null
  desabilitado?: boolean
  rotulo?: string
}) {
  const idBase = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const [recusados, setRecusados] = useState<Recusado[]>([])

  function adicionar(lista: FileList | File[]) {
    const novos: File[] = []
    const fora: Recusado[] = []
    const atuais = [...arquivos]
    for (const f of Array.from(lista)) {
      const motivo = validarArquivo(f)
      if (motivo) {
        fora.push({ nome: f.name, motivo })
        continue
      }
      if (atuais.some((a) => a.name === f.name && a.size === f.size)) continue
      if (atuais.length + novos.length >= MAX_ARQUIVOS_POR_ENVIO) {
        fora.push({ nome: f.name, motivo: `Limite de ${MAX_ARQUIVOS_POR_ENVIO} arquivos por envio.` })
        continue
      }
      novos.push(f)
    }
    setRecusados(fora)
    if (novos.length) aoMudar([...atuais, ...novos])
  }

  function aoSoltar(e: DragEvent) {
    e.preventDefault()
    setArrastando(false)
    if (desabilitado) return
    if (e.dataTransfer.files.length) adicionar(e.dataTransfer.files)
  }

  const idDica = `${idBase}-dica`
  const idErro = `${idBase}-erro`

  return (
    <div className="space-y-2">
      <p id={`${idBase}-rotulo`} className="text-sm font-medium text-ink-900">
        {rotulo}
      </p>
      <button
        type="button"
        disabled={desabilitado}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          if (!desabilitado) setArrastando(true)
        }}
        onDragEnter={(e) => e.preventDefault()}
        onDragLeave={() => setArrastando(false)}
        onDrop={aoSoltar}
        aria-labelledby={`${idBase}-rotulo ${idBase}-acao`}
        aria-describedby={cx(idDica, erro && idErro) || undefined}
        className={cx(
          'flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60',
          arrastando
            ? 'border-brand-500 bg-brand-100/50'
            : erro
              ? 'border-red-300 bg-red-50/40 hover:bg-red-50'
              : 'border-cream-200 bg-cream-50 hover:border-navy-700/40 hover:bg-white',
        )}
      >
        <CloudUpload className={cx('size-7', arrastando ? 'text-brand-600' : 'text-ink-400')} aria-hidden />
        <span id={`${idBase}-acao`} className="text-sm font-medium text-ink-900">
          {arrastando ? 'Solte para adicionar' : (
            <>
              Arraste arquivos ou <span className="text-brand-600 underline underline-offset-2">escolha no computador</span>
            </>
          )}
        </span>
        <span id={idDica} className="text-xs text-ink-400">
          PDF, Office, imagens, ZIP, vídeo e código · até {MAX_ARQUIVOS_POR_ENVIO} arquivos
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ARQUIVOS}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          if (e.target.files) adicionar(e.target.files)
          e.target.value = ''
        }}
      />

      {erro && (
        <p id={idErro} className="text-xs text-red-700">
          {erro}
        </p>
      )}

      {recusados.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 px-3 py-2 ring-1 ring-red-100">
          {recusados.map((r, i) => (
            <li key={`${r.nome}-${i}`} className="flex items-start gap-2 text-xs text-red-700">
              <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">
                <strong className="font-medium">{r.nome}</strong> recusado: {r.motivo}
              </span>
            </li>
          ))}
        </ul>
      )}

      {arquivos.length > 0 && (
        <ul className="divide-y divide-cream-200 rounded-xl ring-1 ring-cream-200" aria-label="Arquivos selecionados">
          {arquivos.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-3 px-3 py-2">
              <IconeArquivo nome={f.name} tamanho="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink-900" title={f.name}>
                  {f.name}
                </p>
                <p className="text-xs text-ink-400">{formatarBytes(f.size)}</p>
              </div>
              <button
                type="button"
                disabled={desabilitado}
                onClick={() => aoMudar(arquivos.filter((_, j) => j !== i))}
                className="rounded-md p-1.5 text-ink-400 hover:bg-cream-100 hover:text-red-700"
                aria-label={`Remover ${f.name}`}
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
