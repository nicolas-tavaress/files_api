/** Erro de API no formato Problem Details (RFC 9457), simplificado. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly errors?: { field: string; message: string }[]

  constructor(
    status: number,
    code: string,
    message: string,
    errors?: { field: string; message: string }[],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.errors = errors
  }
}

export function mensagemDeErro(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Algo deu errado. Tente novamente.'
}
