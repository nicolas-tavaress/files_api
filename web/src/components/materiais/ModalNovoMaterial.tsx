import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Aula } from '../../api/types'
import { extensao } from '../../lib/arquivos'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Botao, CaixaErro } from '../ui'
import { invalidarMateriais } from './cache'
import { FileDropzone } from './FileDropzone'
import {
  CamposMaterial,
  SEM_ERROS,
  errosDe,
  paraInput,
  validarLocal,
  valoresIniciais,
  type ErrosForm,
  type ValoresMaterial,
} from './FormMaterial'

const semExtensao = (nome: string) => nome.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()

export function ModalNovoMaterial({
  aberto,
  aoFechar,
  turmaId,
  materiaId,
  aulas,
  aulaInicial,
}: {
  aberto: boolean
  aoFechar: () => void
  turmaId: string
  materiaId: string
  aulas: Aula[]
  aulaInicial?: string
}) {
  const qc = useQueryClient()
  const avisar = useToast()
  const [valores, setValores] = useState<ValoresMaterial>(() => valoresIniciais(undefined, aulaInicial))
  const [arquivos, setArquivos] = useState<File[]>([])
  const [tipoTocado, setTipoTocado] = useState(false)
  const [erros, setErros] = useState<ErrosForm>(SEM_ERROS)

  useEffect(() => {
    if (aberto) {
      setValores(valoresIniciais(undefined, aulaInicial))
      setArquivos([])
      setTipoTocado(false)
      setErros(SEM_ERROS)
    }
  }, [aberto, aulaInicial])

  const criar = useMutation({
    mutationFn: (acao: 'RASCUNHO' | 'PUBLICAR') =>
      api.materiais.criar(materiaId, { ...paraInput(valores), acao, arquivos }),
    onSuccess: (m, acao) => {
      invalidarMateriais(qc, turmaId, materiaId)
      qc.setQueryData(['material', m.id], m)
      avisar(acao === 'PUBLICAR' ? 'Material publicado para a turma.' : 'Rascunho salvo.')
      aoFechar()
    },
    onError: (err) => setErros(errosDe(err)),
  })

  function aoMudarArquivos(lista: File[]) {
    setArquivos(lista)
    setErros((e) => ({ ...e, campos: { ...e.campos, arquivos: '' } }))
    const primeiro = lista[0]
    if (!primeiro) return
    setValores((v) => {
      const novo = { ...v }
      if (!v.titulo.trim()) novo.titulo = semExtensao(primeiro.name).slice(0, 200)
      if (!tipoTocado && ['ppt', 'pptx', 'odp'].includes(extensao(primeiro.name))) novo.tipo = 'SLIDE'
      return novo
    })
  }

  function enviar(acao: 'RASCUNHO' | 'PUBLICAR') {
    const local = validarLocal(valores)
    if (acao === 'PUBLICAR' && arquivos.length === 0 && !valores.linkExterno.trim()) {
      local.geral = 'Para publicar, adicione pelo menos um arquivo ou um link. Ou salve como rascunho.'
    }
    if (Object.keys(local.campos).length || local.geral) {
      setErros(local)
      return
    }
    setErros(SEM_ERROS)
    criar.mutate(acao)
  }

  const ocupado = criar.isPending
  const acaoAtual = criar.variables

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => !ocupado && aoFechar()}
      titulo="Novo material"
      largura="lg"
      rodape={
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
          <Botao variante="fantasma" onClick={aoFechar} disabled={ocupado}>
            Cancelar
          </Botao>
          <Botao
            variante="secundario"
            onClick={() => enviar('RASCUNHO')}
            carregando={ocupado && acaoAtual === 'RASCUNHO'}
            disabled={ocupado}
          >
            Salvar rascunho
          </Botao>
          <Botao
            variante="destaque"
            onClick={() => enviar('PUBLICAR')}
            carregando={ocupado && acaoAtual === 'PUBLICAR'}
            disabled={ocupado}
            icone={<Send className="size-4" aria-hidden />}
          >
            Publicar agora
          </Botao>
        </div>
      }
    >
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          enviar('PUBLICAR')
        }}
      >
        <FileDropzone
          arquivos={arquivos}
          aoMudar={aoMudarArquivos}
          erro={erros.campos.arquivos || null}
          desabilitado={ocupado}
        />
        <CamposMaterial
          valores={valores}
          aoMudar={(v) => {
            if (v.tipo !== valores.tipo) setTipoTocado(true)
            setValores(v)
          }}
          aulas={aulas}
          erros={erros.campos}
          desabilitado={ocupado}
        />
        {erros.geral && <CaixaErro>{erros.geral}</CaixaErro>}
      </form>
    </Modal>
  )
}
