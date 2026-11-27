import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { Turma, TurmaInput } from '../../api/types'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, CaixaErro, Campo, Input } from '../ui'
import { erroGeral, errosDeCampo } from './erros'

const PERIODO_PADRAO = '2026.2'
const CAMPOS = ['nome', 'disciplina', 'periodo']

/** Cria (sem `turma`) ou edita uma turma. Monte com `key` para reiniciar o formulário. */
export function ModalTurma({
  aberto,
  aoFechar,
  turma,
  aoSalvar,
}: {
  aberto: boolean
  aoFechar: () => void
  turma?: Turma
  aoSalvar?: (t: Turma) => void
}) {
  const id = useId()
  const qc = useQueryClient()
  const avisar = useToast()
  const [form, setForm] = useState<TurmaInput>({
    nome: turma?.nome ?? '',
    disciplina: turma?.disciplina ?? '',
    periodo: turma?.periodo ?? PERIODO_PADRAO,
  })
  const [erroLocal, setErroLocal] = useState<Record<string, string>>({})

  const salvar = useMutation({
    mutationFn: (input: TurmaInput) => (turma ? api.turmas.atualizar(turma.id, input) : api.turmas.criar(input)),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['turmas'] })
      qc.invalidateQueries({ queryKey: ['turma', t.id] })
      avisar(turma ? 'Turma atualizada' : 'Turma criada')
      aoSalvar?.(t)
      aoFechar()
    },
  })

  const erros = { ...errosDeCampo(salvar.error), ...erroLocal }

  function enviar(e: FormEvent) {
    e.preventDefault()
    const input = { nome: form.nome.trim(), disciplina: form.disciplina.trim(), periodo: form.periodo.trim() }
    const novos: Record<string, string> = {}
    if (input.nome.length < 2) novos.nome = 'Informe o nome da turma.'
    if (input.disciplina.length < 2) novos.disciplina = 'Informe a disciplina.'
    if (!/^\d{4}\.[12]$/.test(input.periodo)) novos.periodo = 'Use o formato AAAA.S, por exemplo 2026.2.'
    setErroLocal(novos)
    if (Object.keys(novos).length) return
    salvar.mutate(input)
  }

  const set = (campo: keyof TurmaInput) => (v: string) => {
    setForm((f) => ({ ...f, [campo]: v }))
    if (salvar.error) salvar.reset()
    setErroLocal((er) => {
      const resto = { ...er }
      delete resto[campo]
      return resto
    })
  }

  const geral = erroGeral(salvar.error, CAMPOS)

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={turma ? 'Editar turma' : 'Nova turma'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" form={`${id}-form`} carregando={salvar.isPending}>
            {turma ? 'Salvar alterações' : 'Criar turma'}
          </Botao>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate className="space-y-4">
        {geral && <CaixaErro>{geral}</CaixaErro>}
        <Campo rotulo="Disciplina" htmlFor={`${id}-disciplina`} erro={erros.disciplina}>
          <Input
            id={`${id}-disciplina`}
            value={form.disciplina}
            onChange={(e) => set('disciplina')(e.target.value)}
            placeholder="Ex.: Engenharia de Software"
            aria-invalid={Boolean(erros.disciplina)}
            autoFocus
            required
          />
        </Campo>
        <Campo rotulo="Nome da turma" htmlFor={`${id}-nome`} erro={erros.nome} dica="Como os alunos reconhecem a turma.">
          <Input
            id={`${id}-nome`}
            value={form.nome}
            onChange={(e) => set('nome')(e.target.value)}
            placeholder="Ex.: ES 2026 · Turma A (noite)"
            aria-invalid={Boolean(erros.nome)}
            required
          />
        </Campo>
        <Campo rotulo="Período" htmlFor={`${id}-periodo`} erro={erros.periodo} dica="Formato AAAA.S (ano e semestre).">
          <Input
            id={`${id}-periodo`}
            value={form.periodo}
            onChange={(e) => set('periodo')(e.target.value)}
            placeholder="2026.2"
            inputMode="decimal"
            maxLength={6}
            className="max-w-32"
            aria-invalid={Boolean(erros.periodo)}
            required
          />
        </Campo>
      </form>
    </Modal>
  )
}
