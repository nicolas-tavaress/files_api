import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { Aula, AulaInput } from '../../api/types'
import { hojeISO } from '../../lib/formatos'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, CaixaErro, Campo, Input, Textarea } from '../ui'
import { erroGeral, errosDeCampo } from './erros'

const CAMPOS = ['dataAula', 'numero', 'titulo', 'descricao']

export function invalidarAulas(qc: ReturnType<typeof useQueryClient>, turmaId: string, materiaId: string) {
  qc.invalidateQueries({ queryKey: ['aulas', materiaId] })
  qc.invalidateQueries({ queryKey: ['materiais', materiaId] })
  qc.invalidateQueries({ queryKey: ['materia', materiaId] })
  qc.invalidateQueries({ queryKey: ['materias', turmaId] })
  qc.invalidateQueries({ queryKey: ['turma', turmaId] })
}

/** Cria (sem `aula`) ou edita uma aula. Monte com `key` para reiniciar o formulário. */
export function ModalAula({
  aberto,
  aoFechar,
  turmaId,
  materiaId,
  aula,
  numeroSugerido,
}: {
  aberto: boolean
  aoFechar: () => void
  turmaId: string
  materiaId: string
  aula?: Aula
  numeroSugerido: number
}) {
  const id = useId()
  const qc = useQueryClient()
  const avisar = useToast()
  const [dataAula, setDataAula] = useState(aula?.dataAula ?? hojeISO())
  const [numero, setNumero] = useState(String(aula?.numero ?? numeroSugerido))
  const [titulo, setTitulo] = useState(aula?.titulo ?? '')
  const [descricao, setDescricao] = useState(aula?.descricao ?? '')
  const [erroLocal, setErroLocal] = useState<Record<string, string>>({})

  const salvar = useMutation({
    mutationFn: (input: AulaInput) => (aula ? api.aulas.atualizar(aula.id, input) : api.aulas.criar(materiaId, input)),
    onSuccess: () => {
      invalidarAulas(qc, turmaId, materiaId)
      avisar(aula ? 'Aula atualizada' : 'Aula criada')
      aoFechar()
    },
  })

  const erros = { ...errosDeCampo(salvar.error), ...erroLocal }
  const geral = erroGeral(salvar.error, CAMPOS)

  const limpar = (campo: string) => {
    if (salvar.error) salvar.reset()
    setErroLocal((er) => {
      const resto = { ...er }
      delete resto[campo]
      return resto
    })
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    const n = Number(numero)
    const novos: Record<string, string> = {}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataAula)) novos.dataAula = 'Informe a data da aula.'
    if (!Number.isInteger(n) || n < 1) novos.numero = 'Use um número inteiro a partir de 1.'
    if (titulo.trim().length < 3 || titulo.trim().length > 200) novos.titulo = 'O título deve ter de 3 a 200 caracteres.'
    setErroLocal(novos)
    if (Object.keys(novos).length) return
    salvar.mutate({ dataAula, numero: n, titulo: titulo.trim(), descricao: descricao.trim() || undefined })
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={aula ? `Editar aula ${String(aula.numero).padStart(2, '0')}` : 'Nova aula'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" form={`${id}-form`} carregando={salvar.isPending}>
            {aula ? 'Salvar alterações' : 'Criar aula'}
          </Botao>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate className="space-y-4">
        {geral && <CaixaErro>{geral}</CaixaErro>}
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <Campo rotulo="Número" htmlFor={`${id}-numero`} erro={erros.numero}>
            <Input
              id={`${id}-numero`}
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={numero}
              onChange={(e) => {
                setNumero(e.target.value)
                limpar('numero')
              }}
              aria-invalid={Boolean(erros.numero)}
              required
            />
          </Campo>
          <Campo rotulo="Data" htmlFor={`${id}-data`} erro={erros.dataAula}>
            <Input
              id={`${id}-data`}
              type="date"
              value={dataAula}
              onChange={(e) => {
                setDataAula(e.target.value)
                limpar('dataAula')
              }}
              aria-invalid={Boolean(erros.dataAula)}
              required
            />
          </Campo>
        </div>
        <Campo rotulo="Título" htmlFor={`${id}-titulo`} erro={erros.titulo}>
          <Input
            id={`${id}-titulo`}
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value)
              limpar('titulo')
            }}
            placeholder="Ex.: Introdução a requisitos"
            maxLength={200}
            aria-invalid={Boolean(erros.titulo)}
            autoFocus
            required
          />
        </Campo>
        <Campo rotulo="Descrição (opcional)" htmlFor={`${id}-descricao`} erro={erros.descricao}>
          <Textarea
            id={`${id}-descricao`}
            value={descricao}
            onChange={(e) => {
              setDescricao(e.target.value)
              limpar('descricao')
            }}
            placeholder="O que foi visto nesta aula"
            rows={3}
          />
        </Campo>
      </form>
    </Modal>
  )
}
