import { ApiError } from '../../api/errors'

/** Mapeia os erros de campo de um ApiError 422 para { campo: mensagem }. */
export function errosDeCampo(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.errors) return {}
  return Object.fromEntries(err.errors.map((e) => [e.field, e.message]))
}

/** Mensagem geral, só quando o erro não pertence a um campo específico. */
export function erroGeral(err: unknown, campos: string[]): string | null {
  if (!err) return null
  const porCampo = errosDeCampo(err)
  if (Object.keys(porCampo).some((c) => campos.includes(c))) return null
  if (err instanceof Error) return err.message
  return 'Algo deu errado. Tente novamente.'
}
