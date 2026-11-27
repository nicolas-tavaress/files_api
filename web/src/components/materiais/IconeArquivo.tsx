import {
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileMusic,
  FileSpreadsheet,
  FileText,
  FileVideoCamera,
  Link2,
  Presentation,
  type LucideIcon,
} from 'lucide-react'
import type { Material, TipoMaterial } from '../../api/types'
import { extensao } from '../../lib/arquivos'
import { cx } from '../ui'

const POR_EXTENSAO: [string[], LucideIcon, string][] = [
  [['pdf', 'docx', 'doc', 'odt', 'txt', 'md'], FileText, 'bg-red-50 text-red-700'],
  [['pptx', 'ppt', 'odp'], Presentation, 'bg-brand-100 text-brand-600'],
  [['xlsx', 'xls', 'ods', 'csv'], FileSpreadsheet, 'bg-emerald-50 text-emerald-700'],
  [['png', 'jpg', 'jpeg', 'webp', 'svg'], FileImage, 'bg-sky-50 text-sky-700'],
  [['zip', 'rar', '7z'], FileArchive, 'bg-amber-50 text-amber-700'],
  [['mp4', 'webm'], FileVideoCamera, 'bg-violet-50 text-violet-700'],
  [['mp3'], FileMusic, 'bg-violet-50 text-violet-700'],
  [['py', 'java', 'js', 'sql', 'ipynb', 'c', 'cpp'], FileCode, 'bg-navy-100 text-navy-900'],
]

const POR_TIPO: Partial<Record<TipoMaterial, [LucideIcon, string]>> = {
  SLIDE: [Presentation, 'bg-brand-100 text-brand-600'],
  LINK: [Link2, 'bg-navy-100 text-navy-900'],
}

function resolver(nome?: string, tipo?: TipoMaterial): [LucideIcon, string] {
  if (tipo && POR_TIPO[tipo] && (tipo === 'LINK' || !nome)) return POR_TIPO[tipo]!
  if (nome) {
    const ext = extensao(nome)
    const achado = POR_EXTENSAO.find(([exts]) => exts.includes(ext))
    if (achado) return [achado[1], achado[2]]
  }
  if (tipo && POR_TIPO[tipo]) return POR_TIPO[tipo]!
  return [File, 'bg-cream-200/70 text-ink-600']
}

/** Ícone quadrado para um arquivo (pela extensão) ou material (pelo tipo/1º anexo). */
export function IconeArquivo({
  nome,
  tipo,
  tamanho = 'md',
}: {
  nome?: string
  tipo?: TipoMaterial
  tamanho?: 'sm' | 'md'
}) {
  const [Icone, cor] = resolver(nome, tipo)
  return (
    <span
      aria-hidden
      className={cx(
        'flex shrink-0 items-center justify-center rounded-lg',
        tamanho === 'md' ? 'size-10' : 'size-8',
        cor,
      )}
    >
      <Icone className={tamanho === 'md' ? 'size-5' : 'size-4'} />
    </span>
  )
}

export function IconeMaterial({ material }: { material: Material }) {
  return <IconeArquivo tipo={material.tipo} nome={material.anexos[0]?.nomeOriginal} />
}
