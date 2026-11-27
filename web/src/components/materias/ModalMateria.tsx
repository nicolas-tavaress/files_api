import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { mensagemDeErro } from '../../api/errors'
import type { Materia, MateriaInput } from '../../api/types'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, CaixaErro, Campo, Input, Textarea } from '../ui'
import { erroGeral, errosDeCampo } from '../turmas/erros'
import { invalidarMaterias } from './cache'

const CAMPOS = ['nome', 'descricao']

/** Cria (sem `materia`) ou edita uma matéria. Monte com `key` para reiniciar o formulário. */
export function ModalMateria({
  aberto,
  aoFechar,
  turmaId,
  materia,
  aoCriar,
}: {
  aberto: boolean
  aoFechar: () => void
  turmaId: string
  materia?: Materia
  aoCriar?: (m: Materia) => void
}) {
  const id = useId()
  const qc = useQueryClient()
  const avisar = useToast()
  const [nome, setNome] = useState(materia?.nome ?? '')
  const [descricao, setDescricao] = useState(materia?.descricao ?? '')
  const [erroLocal, setErroLocal] = useState<Record<string, string>>({})

  const salvar = useMutation({
    mutationFn: (input: MateriaInput) =>
      materia ? api.materias.atualizar(materia.id, input) : api.materias.criar(turmaId, input),
    onSuccess: (m) => {
      invalidarMaterias(qc, turmaId, m.id)
      avisar(materia ? 'Matéria atualizada' : 'Matéria criada')
      if (!materia) aoCriar?.(m)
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
    const input = { nome: nome.trim(), descricao: descricao.trim() || undefined }
    const novos: Record<string, string> = {}
    if (input.nome.length < 2 || input.nome.length > 120) novos.nome = 'O nome deve ter de 2 a 120 caracteres.'
    setErroLocal(novos)
    if (Object.keys(novos).length) return
    salvar.mutate(input)
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => !salvar.isPending && aoFechar()}
      titulo={materia ? 'Editar matéria' : 'Nova matéria'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvar.isPending}>
            Cancelar
          </Botao>
          <Botao type="submit" form={`${id}-form`} carregando={salvar.isPending}>
            {materia ? 'Salvar alterações' : 'Criar matéria'}
          </Botao>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate className="space-y-4">
        {geral && <CaixaErro>{geral}</CaixaErro>}
        <Campo rotulo="Nome da matéria" htmlFor={`${id}-nome`} erro={erros.nome}>
          <Input
            id={`${id}-nome`}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value)
              limpar('nome')
            }}
            placeholder="Ex.: Engenharia de Software"
            maxLength={120}
            aria-invalid={Boolean(erros.nome)}
            autoFocus
            required
          />
        </Campo>
        <Campo
          rotulo="Descrição (opcional)"
          htmlFor={`${id}-descricao`}
          erro={erros.descricao}
          dica="Uma frase sobre o conteúdo, para os alunos se situarem."
        >
          <Textarea
            id={`${id}-descricao`}
            value={descricao}
            onChange={(e) => {
              setDescricao(e.target.value)
              limpar('descricao')
            }}
            placeholder="Ex.: Requisitos, modelagem e testes de software"
            rows={3}
          />
        </Campo>
      </form>
    </Modal>
  )
}

/** Confirmação de exclusão. A API recusa (409) se houver material publicado; a mensagem dela aparece aqui. */
export function ModalExcluirMateria({
  materia,
  aoFechar,
  voltarPara,
}: {
  materia: Materia
  aoFechar: () => void
  /** Rota para onde ir depois de excluir (ex.: a turma, quando se está na própria matéria). */
  voltarPara?: string
}) {
  const qc = useQueryClient()
  const avisar = useToast()
  const navegar = useNavigate()
  const excluir = useMutation({
    mutationFn: () => api.materias.excluir(materia.id),
    onSuccess: () => {
      invalidarMaterias(qc, materia.turmaId)
      avisar(`Matéria “${materia.nome}” excluída`)
      aoFechar()
      if (voltarPara) navegar(voltarPara, { replace: true })
    },
  })

  return (
    <Modal
      aberto
      aoFechar={() => !excluir.isPending && aoFechar()}
      titulo="Excluir matéria?"
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={excluir.isPending}>
            Cancelar
          </Botao>
          <Botao
            variante="perigo"
            icone={<Trash2 className="size-4" aria-hidden />}
            carregando={excluir.isPending}
            onClick={() => excluir.mutate()}
          >
            Excluir matéria
          </Botao>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-600">
        <p>
          <strong className="break-words text-ink-900">{materia.nome}</strong> será excluída com suas aulas e
          materiais em rascunho ou arquivados. Essa ação não pode ser desfeita.
        </p>
        {materia.totalMateriais > 0 && (
          <p>Se houver material publicado, arquive ou exclua esses materiais antes.</p>
        )}
        {excluir.error && <CaixaErro>{mensagemDeErro(excluir.error)}</CaixaErro>}
      </div>
    </Modal>
  )
}
