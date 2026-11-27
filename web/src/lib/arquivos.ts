// Regras de arquivo (seção 8 da doc). Usadas no cliente e no mock; o backend repete.

const MB = 1024 * 1024

interface Categoria {
  nome: string
  extensoes: string[]
  limiteBytes: number
}

export const CATEGORIAS_ARQUIVO: Categoria[] = [
  { nome: 'Documentos', extensoes: ['pdf', 'docx', 'doc', 'odt', 'txt', 'md'], limiteBytes: 100 * MB },
  { nome: 'Apresentações', extensoes: ['pptx', 'ppt', 'odp'], limiteBytes: 100 * MB },
  { nome: 'Planilhas', extensoes: ['xlsx', 'xls', 'ods', 'csv'], limiteBytes: 100 * MB },
  { nome: 'Imagens', extensoes: ['png', 'jpg', 'jpeg', 'webp', 'svg'], limiteBytes: 20 * MB },
  { nome: 'Compactados', extensoes: ['zip', 'rar', '7z'], limiteBytes: 500 * MB },
  { nome: 'Vídeo e áudio', extensoes: ['mp4', 'webm', 'mp3'], limiteBytes: 500 * MB },
  { nome: 'Código-fonte', extensoes: ['py', 'java', 'js', 'sql', 'ipynb', 'c', 'cpp'], limiteBytes: 20 * MB },
]

export const EXTENSOES_BLOQUEADAS = ['exe', 'bat', 'cmd', 'msi', 'sh', 'ps1', 'dll', 'jar']

export const MAX_ARQUIVOS_POR_ENVIO = 10

/** Valor para o atributo `accept` de <input type="file">. */
export const ACCEPT_ARQUIVOS = CATEGORIAS_ARQUIVO.flatMap((c) => c.extensoes.map((e) => `.${e}`)).join(',')

export function extensao(nome: string): string {
  const i = nome.lastIndexOf('.')
  return i >= 0 ? nome.slice(i + 1).toLowerCase() : ''
}

/** Retorna uma mensagem de erro ou null se o arquivo é aceito. */
export function validarArquivo(arquivo: { name: string; size: number }): string | null {
  const ext = extensao(arquivo.name)
  if (!ext) return `"${arquivo.name}" não tem extensão.`
  if (EXTENSOES_BLOQUEADAS.includes(ext)) return `Arquivos .${ext} não são aceitos.`
  const cat = CATEGORIAS_ARQUIVO.find((c) => c.extensoes.includes(ext))
  if (!cat) return `Tipo .${ext} não permitido.`
  if (arquivo.size > cat.limiteBytes) {
    return `"${arquivo.name}" passa do limite de ${formatarBytes(cat.limiteBytes)} para ${cat.nome.toLowerCase()}.`
  }
  if (arquivo.size === 0) return `"${arquivo.name}" está vazio.`
  return null
}

export function formatarBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`
  return `${(mb / 1024).toFixed(1)} GB`
}

/** Dispara o download de um Blob no navegador. */
export function salvarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
