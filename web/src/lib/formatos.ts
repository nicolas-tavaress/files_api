import type { StatusMaterial, TipoMaterial } from '../api/types'

export const ROTULO_TIPO: Record<TipoMaterial, string> = {
  SLIDE: 'Slides',
  ATIVIDADE: 'Atividade',
  TRABALHO: 'Trabalho',
  RESUMO_PROVA: 'Resumo de prova',
  APOSTILA: 'Apostila',
  LINK: 'Link',
  OUTRO: 'Outro',
}

export const ROTULO_STATUS: Record<StatusMaterial, string> = {
  RASCUNHO: 'Rascunho',
  PUBLICADO: 'Publicado',
  ARQUIVADO: 'Arquivado',
}

const fmtData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
const fmtDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const fmtHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Aceita ISO completo ou AAAA-MM-DD (tratado como data local). */
function paraDate(valor: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00`) : new Date(valor)
}

export const formatarData = (v: string) => fmtData.format(paraDate(v))
export const formatarDataHora = (v: string) => fmtDataHora.format(paraDate(v))
export const formatarHora = (v: string) => fmtHora.format(paraDate(v))

export function hojeISO(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
