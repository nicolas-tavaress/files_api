import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  Download,
  ExternalLink,
  Eye,
  FileX,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { ApiError, mensagemDeErro } from '../api/errors'
import type { Anexo, Aula, Material } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { COR_STATUS, invalidarMateriais, rotuloAula } from '../components/materiais/cache'
import { FileDropzone } from '../components/materiais/FileDropzone'
import {
  CamposMaterial,
  SEM_ERROS,
  errosDe,
  paraInput,
  validarLocal,
  valoresIniciais,
  type ErrosForm,
  type ValoresMaterial,
} from '../components/materiais/FormMaterial'
import { IconeArquivo, IconeMaterial } from '../components/materiais/IconeArquivo'
import { useBaixarAnexo } from '../components/materiais/useBaixarAnexo'
import { Voltar } from '../components/Voltar'
import { Botao, CaixaErro, Carregando, Cartao, Selo, Vazio } from '../components/ui'
import { extensao, formatarBytes } from '../lib/arquivos'
import { ROTULO_STATUS, ROTULO_TIPO, formatarData, formatarDataHora } from '../lib/formatos'
import { useRecentes } from '../lib/recentes'
import { useTituloPagina } from '../lib/useTituloPagina'

type TipoPrevia = 'pdf' | 'imagem'

function tipoPrevia(a: Anexo): TipoPrevia | null {
  const ext = extensao(a.nomeOriginal)
  if (a.mimeType === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (a.mimeType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)) return 'imagem'
  return null
}

const MIME_PREVIA: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}

export default function MaterialDetalhe() {
  const { materialId = '' } = useParams()
  const { ehProfessor } = useAuth()
  const qc = useQueryClient()
  const avisar = useToast()
  const navegar = useNavigate()
  const { baixar, baixandoId } = useBaixarAnexo()

  const material = useQuery({
    queryKey: ['material', materialId],
    queryFn: () => api.materiais.obter(materialId),
    retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
  })
  const m = material.data
  const turmaId = m?.turmaId ?? ''
  const materiaId = m?.materiaId ?? ''

  const materia = useQuery({
    queryKey: ['materia', materiaId],
    queryFn: () => api.materias.obter(materiaId),
    enabled: !!materiaId,
  })
  const aulas = useQuery({
    queryKey: ['aulas', materiaId],
    queryFn: () => api.aulas.listar(materiaId),
    enabled: !!materiaId,
  })
  const listaAulas = useMemo(() => [...(aulas.data ?? [])].sort((a, b) => a.numero - b.numero), [aulas.data])
  const aula = m?.aulaId ? listaAulas.find((a) => a.id === m.aulaId) : undefined

  const [editando, setEditando] = useState(false)
  const [adicionando, setAdicionando] = useState(false)
  const [previa, setPrevia] = useState<Anexo | null>(null)
  const [removendo, setRemovendo] = useState<Anexo | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  const urlMateria = `/materias/${materiaId}`

  const naoEncontrado = material.error instanceof ApiError && material.error.status === 404
  const nomeMateria = materia.data?.nome
  const nomeTurma = materia.data?.turma.nome
  useTituloPagina(
    m ? (nomeMateria ? `${m.titulo} · ${nomeMateria}` : m.titulo) : naoEncontrado ? 'Material não encontrado' : 'Material',
  )

  // "Continuar de onde parou": registra a visita; some da lista se deixou de existir.
  const { registrar, remover } = useRecentes()
  const [idVisto, tituloVisto] = [m?.id, m?.titulo]
  useEffect(() => {
    if (idVisto && tituloVisto && nomeMateria)
      registrar({ tipo: 'MATERIAL', id: idVisto, titulo: tituloVisto, caminho: `${nomeTurma ?? ''} › ${nomeMateria}` })
  }, [idVisto, tituloVisto, nomeMateria, nomeTurma, registrar])
  useEffect(() => {
    if (naoEncontrado) remover('MATERIAL', materialId)
  }, [naoEncontrado, materialId, remover])

  function aplicar(novo: Material) {
    qc.setQueryData(['material', novo.id], novo)
    invalidarMateriais(qc, novo.turmaId, novo.materiaId, novo.id)
  }

  const mudarStatus = useMutation({
    mutationFn: (acao: 'publicar' | 'arquivar') =>
      acao === 'publicar' ? api.materiais.publicar(materialId) : api.materiais.arquivar(materialId),
    onMutate: () => setErroAcao(null),
    onSuccess: (novo, acao) => {
      aplicar(novo)
      avisar(acao === 'publicar' ? 'Material publicado para a turma.' : 'Material arquivado. Os alunos não o veem mais.')
    },
    onError: (err) => setErroAcao(mensagemDeErro(err)),
  })

  const removerAnexo = useMutation({
    mutationFn: (anexoId: string) => api.materiais.removerAnexo(materialId, anexoId),
    onSuccess: (novo) => {
      aplicar(novo)
      setRemovendo(null)
      avisar('Arquivo removido.')
    },
  })

  const excluir = useMutation({
    mutationFn: () => api.materiais.excluir(materialId),
    onSuccess: () => {
      invalidarMateriais(qc, turmaId, materiaId)
      qc.removeQueries({ queryKey: ['material', materialId] })
      avisar('Material excluído.')
      navegar(urlMateria, { replace: true })
    },
  })

  if (material.isPending) return <Carregando texto="Carregando material…" />

  if (material.isError || !m) {
    const naoExiste = material.error instanceof ApiError && material.error.status === 404
    return (
      <div className="mx-auto max-w-xl py-8">
        <Vazio
          icone={<FileX className="size-8" aria-hidden />}
          titulo={naoExiste ? 'Material não encontrado' : 'Não foi possível abrir o material'}
          descricao={
            naoExiste
              ? 'Ele pode ter sido excluído ou você não tem acesso a esta turma.'
              : mensagemDeErro(material.error)
          }
          acao={
            <Link
              to="/turmas"
              className="inline-flex h-10 items-center rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
            >
              Voltar para minhas turmas
            </Link>
          }
        />
      </div>
    )
  }

  const ocupado = mudarStatus.isPending

  return (
    <div className="space-y-6">
      <Voltar className="" para={urlMateria} rotulo={materia.data?.nome ?? 'a matéria'} />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <IconeMaterial material={m} />
          <div className="min-w-0">
            {nomeMateria && (
              <p className="mb-1 text-xs font-semibold tracking-[0.14em] break-words text-brand-600 uppercase">
                {nomeTurma && (
                  <>
                    <Link to={`/turmas/${turmaId}`} className="hover:underline">
                      {nomeTurma}
                    </Link>
                    <span> · </span>
                  </>
                )}
                <Link to={urlMateria} className="hover:underline">
                  {nomeMateria}
                </Link>
              </p>
            )}
            <h1 className="text-2xl font-semibold break-words text-ink-900 sm:text-3xl">{m.titulo}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Selo cor="navy">{ROTULO_TIPO[m.tipo]}</Selo>
              {ehProfessor && <Selo cor={COR_STATUS[m.status]}>{ROTULO_STATUS[m.status]}</Selo>}
              {aula && (
                <Link
                  to={`${urlMateria}?aula=${encodeURIComponent(aula.id)}`}
                  className="rounded-full transition-opacity hover:opacity-80"
                  title={`Ver materiais da ${rotuloAula(aula)}`}
                >
                  <Selo className="underline-offset-2 hover:underline">
                    {rotuloAula(aula)}
                    <span className="sr-only">: ver todos os materiais desta aula</span>
                  </Selo>
                </Link>
              )}
            </div>
          </div>
        </div>
        {ehProfessor && (
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Botao variante="secundario" icone={<Pencil className="size-4" aria-hidden />} onClick={() => setEditando(true)}>
              Editar
            </Botao>
            {m.status === 'RASCUNHO' && (
              <Botao
                variante="destaque"
                icone={<Send className="size-4" aria-hidden />}
                carregando={ocupado}
                onClick={() => mudarStatus.mutate('publicar')}
              >
                Publicar
              </Botao>
            )}
            {m.status === 'PUBLICADO' && (
              <Botao
                variante="secundario"
                icone={<Archive className="size-4" aria-hidden />}
                carregando={ocupado}
                onClick={() => mudarStatus.mutate('arquivar')}
              >
                Arquivar
              </Botao>
            )}
            {m.status === 'ARQUIVADO' && (
              <Botao
                variante="primario"
                icone={<RotateCcw className="size-4" aria-hidden />}
                carregando={ocupado}
                onClick={() => mudarStatus.mutate('publicar')}
              >
                Republicar
              </Botao>
            )}
            {m.status !== 'PUBLICADO' && (
              <Botao variante="perigo" icone={<Trash2 className="size-4" aria-hidden />} onClick={() => setExcluindo(true)}>
                Excluir
              </Botao>
            )}
          </div>
        )}
      </header>

      {erroAcao && <CaixaErro>{erroAcao}</CaixaErro>}

      {ehProfessor && m.status !== 'PUBLICADO' && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-100">
          {m.status === 'RASCUNHO'
            ? 'Rascunho: só professores da turma veem este material até ele ser publicado.'
            : 'Arquivado: os alunos não veem mais este material. Republique para torná-lo visível de novo.'}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-6">
          {(m.descricao || m.linkExterno) && (
            <Cartao className="space-y-4 p-5">
              {m.descricao && (
                <div>
                  <h2 className="mb-1.5 text-sm font-semibold text-ink-900">Descrição</h2>
                  <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-ink-600">{m.descricao}</p>
                </div>
              )}
              {m.linkExterno && (
                <a
                  href={m.linkExterno}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex max-w-full items-center gap-2 rounded-lg bg-navy-100/60 px-3 py-2 text-sm font-medium text-navy-900 hover:bg-navy-100"
                >
                  <ExternalLink className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">{m.linkExterno}</span>
                  <span className="sr-only">(abre em nova aba)</span>
                </a>
              )}
            </Cartao>
          )}

          <Cartao>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200 px-5 py-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
                <Paperclip className="size-4 text-ink-400" aria-hidden />
                Arquivos
                <span className="text-sm font-normal text-ink-400">({m.anexos.length})</span>
              </h2>
              {ehProfessor && (
                <Botao
                  variante="secundario"
                  tamanho="sm"
                  icone={<Plus className="size-4" aria-hidden />}
                  onClick={() => setAdicionando(true)}
                >
                  Adicionar arquivos
                </Botao>
              )}
            </div>
            {m.anexos.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-600">
                {m.linkExterno ? 'Este material é só o link acima.' : 'Nenhum arquivo anexado.'}
              </p>
            ) : (
              <ul className="divide-y divide-cream-200">
                {m.anexos.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <IconeArquivo nome={a.nomeOriginal} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium text-ink-900" title={a.nomeOriginal}>
                        {a.nomeOriginal}
                      </p>
                      <p className="text-xs text-ink-400">
                        {formatarBytes(a.tamanhoBytes)} · enviado em {formatarDataHora(a.enviadoEm)}
                      </p>
                    </div>
                    <div className="ml-13 flex items-center gap-1.5 sm:ml-0">
                      {tipoPrevia(a) && (
                        <Botao
                          variante="fantasma"
                          tamanho="sm"
                          icone={<Eye className="size-4" aria-hidden />}
                          onClick={() => setPrevia(a)}
                          aria-label={`Visualizar ${a.nomeOriginal}`}
                        >
                          <span className="hidden sm:inline">Visualizar</span>
                        </Botao>
                      )}
                      <Botao
                        variante="secundario"
                        tamanho="sm"
                        icone={<Download className="size-4" aria-hidden />}
                        carregando={baixandoId === a.id}
                        onClick={() => baixar(a)}
                        aria-label={`Baixar ${a.nomeOriginal}`}
                      >
                        Baixar
                      </Botao>
                      {ehProfessor && (
                        <button
                          type="button"
                          onClick={() => {
                            removerAnexo.reset()
                            setRemovendo(a)
                          }}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-700"
                          aria-label={`Remover ${a.nomeOriginal}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>

        <Cartao className="h-fit p-5">
          <h2 className="sr-only">Detalhes</h2>
          <dl className="space-y-3 text-sm">
            <Info rotulo="Autor">{m.autor.nome}</Info>
            <Info rotulo="Aula">{aula ? `${rotuloAula(aula)} · ${aula.titulo}` : 'Sem aula vinculada'}</Info>
            {aula && <Info rotulo="Data da aula">{formatarData(aula.dataAula)}</Info>}
            <Info rotulo="Publicado em">{m.publicadoEm ? formatarDataHora(m.publicadoEm) : 'Ainda não publicado'}</Info>
            <Info rotulo="Criado em">{formatarDataHora(m.criadoEm)}</Info>
            <Info rotulo="Atualizado em">{formatarDataHora(m.atualizadoEm)}</Info>
          </dl>
        </Cartao>
      </div>

      {ehProfessor && (
        <>
          <ModalEditar aberto={editando} aoFechar={() => setEditando(false)} material={m} aulas={listaAulas} aoSalvar={aplicar} />
          <ModalAdicionar
            aberto={adicionando}
            aoFechar={() => setAdicionando(false)}
            material={m}
            aoSalvar={aplicar}
          />
          <ModalConfirmar
            aberto={!!removendo}
            aoFechar={() => !removerAnexo.isPending && setRemovendo(null)}
            titulo="Remover arquivo?"
            confirmar="Remover arquivo"
            carregando={removerAnexo.isPending}
            erro={removerAnexo.error ? mensagemDeErro(removerAnexo.error) : null}
            aoConfirmar={() => removendo && removerAnexo.mutate(removendo.id)}
          >
            <strong className="break-words text-ink-900">{removendo?.nomeOriginal}</strong> será apagado deste material. Essa
            ação não pode ser desfeita.
          </ModalConfirmar>
          <ModalConfirmar
            aberto={excluindo}
            aoFechar={() => {
              if (excluir.isPending) return
              excluir.reset()
              setExcluindo(false)
            }}
            titulo="Excluir material?"
            confirmar="Excluir material"
            carregando={excluir.isPending}
            erro={excluir.error ? mensagemDeErro(excluir.error) : null}
            aoConfirmar={() => excluir.mutate()}
          >
            <strong className="break-words text-ink-900">{m.titulo}</strong> e{' '}
            {m.anexos.length === 1 ? 'seu arquivo serão apagados' : `seus ${m.anexos.length} arquivos serão apagados`}.
            Essa ação não pode ser desfeita.
          </ModalConfirmar>
        </>
      )}

      <ModalPrevia anexo={previa} aoFechar={() => setPrevia(null)} aoBaixar={baixar} baixandoId={baixandoId} />
    </div>
  )
}

function Info({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-ink-400 uppercase">{rotulo}</dt>
      <dd className="mt-0.5 break-words text-ink-900">{children}</dd>
    </div>
  )
}

function ModalEditar({
  aberto,
  aoFechar,
  material,
  aulas,
  aoSalvar,
}: {
  aberto: boolean
  aoFechar: () => void
  material: Material
  aulas: Aula[]
  aoSalvar: (m: Material) => void
}) {
  const avisar = useToast()
  const [valores, setValores] = useState<ValoresMaterial>(() => valoresIniciais(material))
  const [erros, setErros] = useState<ErrosForm>(SEM_ERROS)

  useEffect(() => {
    if (aberto) {
      setValores(valoresIniciais(material))
      setErros(SEM_ERROS)
    }
    // Recarrega só ao abrir; edições externas durante a edição não sobrescrevem o formulário.
  }, [aberto])

  const salvar = useMutation({
    mutationFn: () => api.materiais.atualizar(material.id, paraInput(valores)),
    onSuccess: (novo) => {
      aoSalvar(novo)
      avisar('Alterações salvas.')
      aoFechar()
    },
    onError: (err) => setErros(errosDe(err)),
  })

  function enviar() {
    const local = validarLocal(valores)
    if (Object.keys(local.campos).length) return setErros(local)
    setErros(SEM_ERROS)
    salvar.mutate()
  }

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => !salvar.isPending && aoFechar()}
      titulo="Editar material"
      largura="lg"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvar.isPending}>
            Cancelar
          </Botao>
          <Botao onClick={enviar} carregando={salvar.isPending}>
            Salvar alterações
          </Botao>
        </>
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          enviar()
        }}
      >
        <CamposMaterial
          valores={valores}
          aoMudar={setValores}
          aulas={aulas}
          erros={erros.campos}
          desabilitado={salvar.isPending}
        />
        {erros.geral && <CaixaErro>{erros.geral}</CaixaErro>}
      </form>
    </Modal>
  )
}

function ModalAdicionar({
  aberto,
  aoFechar,
  material,
  aoSalvar,
}: {
  aberto: boolean
  aoFechar: () => void
  material: Material
  aoSalvar: (m: Material) => void
}) {
  const avisar = useToast()
  const [arquivos, setArquivos] = useState<File[]>([])
  const enviar = useMutation({
    mutationFn: () => api.materiais.adicionarAnexos(material.id, arquivos),
    onSuccess: (novo) => {
      aoSalvar(novo)
      avisar(arquivos.length === 1 ? 'Arquivo adicionado.' : `${arquivos.length} arquivos adicionados.`)
      aoFechar()
    },
  })

  useEffect(() => {
    if (aberto) {
      setArquivos([])
      enviar.reset()
    }
  }, [aberto])

  const erros = enviar.error ? errosDe(enviar.error) : SEM_ERROS

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => !enviar.isPending && aoFechar()}
      titulo="Adicionar arquivos"
      largura="lg"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={enviar.isPending}>
            Cancelar
          </Botao>
          <Botao onClick={() => enviar.mutate()} carregando={enviar.isPending} disabled={arquivos.length === 0}>
            {arquivos.length > 1 ? `Enviar ${arquivos.length} arquivos` : 'Enviar arquivo'}
          </Botao>
        </>
      }
    >
      <div className="space-y-3">
        <FileDropzone
          arquivos={arquivos}
          aoMudar={setArquivos}
          desabilitado={enviar.isPending}
          erro={erros.campos.arquivos || null}
        />
        {erros.geral && <CaixaErro>{erros.geral}</CaixaErro>}
      </div>
    </Modal>
  )
}

function ModalConfirmar({
  aberto,
  aoFechar,
  titulo,
  confirmar,
  carregando,
  erro,
  aoConfirmar,
  children,
}: {
  aberto: boolean
  aoFechar: () => void
  titulo: string
  confirmar: string
  carregando: boolean
  erro: string | null
  aoConfirmar: () => void
  children: ReactNode
}) {
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={titulo}
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={carregando}>
            Cancelar
          </Botao>
          <Botao
            variante="perigo"
            onClick={aoConfirmar}
            carregando={carregando}
          >
            {confirmar}
          </Botao>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink-600">{children}</p>
        {erro && <CaixaErro>{erro}</CaixaErro>}
      </div>
    </Modal>
  )
}

function ModalPrevia({
  anexo,
  aoFechar,
  aoBaixar,
  baixandoId,
}: {
  anexo: Anexo | null
  aoFechar: () => void
  aoBaixar: (a: Anexo) => void
  baixandoId: string | null
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!anexo) return
    let cancelado = false
    let criada: string | null = null
    setUrl(null)
    setErro(null)
    api.materiais
      .baixarAnexo(anexo.id)
      .then(({ blob }) => {
        if (cancelado) return
        const tipo = MIME_PREVIA[extensao(anexo.nomeOriginal)] ?? (blob.type || anexo.mimeType)
        criada = URL.createObjectURL(blob.type === tipo ? blob : new Blob([blob], { type: tipo }))
        setUrl(criada)
      })
      .catch((err) => !cancelado && setErro(mensagemDeErro(err)))
    return () => {
      cancelado = true
      if (criada) URL.revokeObjectURL(criada)
    }
  }, [anexo])

  const tipo = anexo ? tipoPrevia(anexo) : null

  return (
    <Modal
      aberto={!!anexo}
      aoFechar={aoFechar}
      titulo={anexo ? `Visualizar · ${anexo.nomeOriginal}` : 'Visualizar'}
      largura="lg"
      rodape={
        anexo && (
          <>
            <Botao variante="fantasma" onClick={aoFechar}>
              Fechar
            </Botao>
            <Botao
              icone={<Download className="size-4" aria-hidden />}
              carregando={baixandoId === anexo.id}
              onClick={() => aoBaixar(anexo)}
            >
              Baixar
            </Botao>
          </>
        )
      }
    >
      {erro ? (
        <CaixaErro>{erro}</CaixaErro>
      ) : !url ? (
        <Carregando texto="Abrindo arquivo…" />
      ) : tipo === 'pdf' ? (
        <iframe src={url} title={`Pré-visualização de ${anexo?.nomeOriginal}`} className="h-[65vh] w-full rounded-lg ring-1 ring-cream-200" />
      ) : (
        <img
          src={url}
          alt={`Pré-visualização de ${anexo?.nomeOriginal}`}
          className="mx-auto max-h-[65vh] max-w-full rounded-lg object-contain"
        />
      )}
    </Modal>
  )
}
