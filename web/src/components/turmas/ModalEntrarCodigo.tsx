import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import { ApiError } from '../../api/errors'
import type { Turma } from '../../api/types'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, Campo, Input } from '../ui'

const ALFABETO = /[^A-Z0-9]/g

export function ModalEntrarCodigo({
  aberto,
  aoFechar,
  aoEntrar,
}: {
  aberto: boolean
  aoFechar: () => void
  aoEntrar?: (t: Turma) => void
}) {
  const id = useId()
  const qc = useQueryClient()
  const avisar = useToast()
  const [codigo, setCodigo] = useState('')
  const [erroLocal, setErroLocal] = useState<string | null>(null)

  const entrar = useMutation({
    mutationFn: (c: string) => api.turmas.entrarPorCodigo(c),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['turmas'] })
      avisar(`Você entrou em ${t.nome}`)
      aoEntrar?.(t)
      aoFechar()
    },
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (codigo.length !== 6) {
      setErroLocal('O código tem 6 caracteres.')
      return
    }
    entrar.mutate(codigo)
  }

  const erroApi = entrar.error
    ? entrar.error instanceof ApiError && entrar.error.status === 404
      ? 'Nenhuma turma encontrada com este código. Confira com seu professor.'
      : entrar.error.message
    : null
  const erro = erroLocal ?? erroApi

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Entrar com código"
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" form={`${id}-form`} carregando={entrar.isPending}>
            Entrar na turma
          </Botao>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate className="space-y-3">
        <p className="text-sm text-ink-600">Digite o código de convite que seu professor compartilhou.</p>
        <Campo rotulo="Código de convite" htmlFor={`${id}-codigo`} erro={erro} dica="6 letras ou números.">
          <Input
            id={`${id}-codigo`}
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value.toUpperCase().replace(ALFABETO, '').slice(0, 6))
              setErroLocal(null)
              entrar.reset()
            }}
            placeholder="ABC123"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={6}
            aria-invalid={Boolean(erro)}
            autoFocus
            className="h-12 text-center font-mono text-xl tracking-[0.4em] uppercase"
          />
        </Campo>
      </form>
    </Modal>
  )
}
