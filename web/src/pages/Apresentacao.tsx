import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Clock, Copy, ExternalLink, Info, Power, QrCode, Users } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { ApiError, mensagemDeErro } from '../api/errors'
import type { SalaApresentacao } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import {
  avisoDoLink,
  formatarRelogio,
  linkDaSala,
  salaAtivaSalva,
  useTempoRestante,
} from '../components/apresentacao/tempo'
import { Logo } from '../components/Logo'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { Botao, CaixaErro } from '../components/ui'
import { useTituloPagina } from '../lib/useTituloPagina'
import { ocultarVLibras } from '../lib/vlibras'


export default function Apresentacao() {
  const { sessao, ehDemo, sincronizar } = useAuth()
  const qc = useQueryClient()
  const [token, setToken] = useState<string | null>(() => salaAtivaSalva.ler())
  useTituloPagina('Modo apresentação')

  // Tela projetada: o botão do VLibras cobriria o QR. Quem assiste usa no celular.
  useEffect(() => {
    ocultarVLibras(true)
    return () => ocultarVLibras(false)
  }, [])

  function definirToken(t: string | null) {
    salaAtivaSalva.gravar(t)
    setToken(t)
  }

  const sala = useQuery({
    queryKey: ['apresentacao', 'sala', token],
    queryFn: () => api.salas.obter(token!),
    enabled: Boolean(token),
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
    staleTime: 0,
  })

  // Sala sumiu, foi encerrada (em outra aba) ou venceu: volta ao início.
  const inexistente = sala.error instanceof ApiError && sala.error.status === 404
  const encerrada = sala.data?.encerrada === true
  useEffect(() => {
    if (token && (inexistente || encerrada)) definirToken(null)
  }, [token, inexistente, encerrada])

  const criar = useMutation({
    mutationFn: () => api.salas.criar(),
    onSuccess: (nova) => {
      qc.setQueryData(['apresentacao', 'sala', nova.token], nova)
      definirToken(nova.token)
    },
  })

  const voltarPara = sessao && !ehDemo ? '/turmas' : '/login'
  const ativa = token && sala.data && !sala.data.encerrada ? sala.data : null

  return (
    <div className="min-h-screen bg-navy-950 text-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-8">
        <Logo claro />
        <Link
          to={voltarPara}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-navy-100/70 hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {sessao && !ehDemo ? 'Minhas turmas' : 'Entrar'}
        </Link>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-12 sm:px-8">
        {ativa ? (
          <SalaAtiva
            sala={ativa}
            aoExpirar={() => definirToken(null)}
            aoEncerrar={() => {
              definirToken(null)
              sincronizar()
            }}
          />
        ) : token && sala.isPending ? (
          <p className="py-32 text-center text-lg text-navy-100/60" role="status">
            Carregando sala…
          </p>
        ) : (
          <SemSala
            gerando={criar.isPending}
            erro={criar.isError ? mensagemDeErro(criar.error) : sala.isError && !inexistente ? mensagemDeErro(sala.error) : null}
            aoGerar={() => criar.mutate()}
          />
        )}
      </main>
    </div>
  )
}

function SemSala({ gerando, erro, aoGerar }: { gerando: boolean; erro: string | null; aoGerar: () => void }) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center py-12 text-center sm:py-20">
      <span className="mb-6 flex size-16 items-center justify-center rounded-2xl bg-white/10">
        <QrCode className="size-8 text-brand-400" aria-hidden />
      </span>
      <p className="mb-3 text-sm font-semibold tracking-[0.16em] text-brand-400 uppercase">Modo apresentação</p>
      <h1 className="text-4xl leading-tight font-bold sm:text-6xl">Mostre o AulaHub ao vivo</h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-navy-100/80 sm:text-xl">
        Gere uma sala privada com turmas e materiais de exemplo. Quem escanear o QR code entra na hora, sem cadastro,
        e pode usar o sistema como professor ou como aluno. Os dados são isolados e somem quando você encerrar a sala.
      </p>

      {erro && (
        <div className="mt-8 w-full max-w-md text-left">
          <CaixaErro>{erro}</CaixaErro>
        </div>
      )}

      <Botao
        variante="destaque"
        tamanho="lg"
        className="mt-10 h-16 px-8 text-lg"
        carregando={gerando}
        icone={<QrCode className="size-5" aria-hidden />}
        onClick={aoGerar}
      >
        Gerar sala de apresentação
      </Botao>

      {avisoDoLink() && (
        <p className="mt-10 flex max-w-xl items-start gap-2 text-left text-xs leading-relaxed text-navy-100/60">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {avisoDoLink()}
        </p>
      )}
    </section>
  )
}

function SalaAtiva({
  sala,
  aoExpirar,
  aoEncerrar,
}: {
  sala: SalaApresentacao
  aoExpirar: () => void
  aoEncerrar: () => void
}) {
  const avisar = useToast()
  const link = linkDaSala(sala.token)
  const restante = useTempoRestante(sala.expiraEm)
  const [copiado, setCopiado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  useEffect(() => {
    if (restante === 0) aoExpirar()
  }, [restante, aoExpirar])

  const encerrar = useMutation({
    mutationFn: () => api.salas.encerrar(sala.token),
    onSuccess: () => {
      setConfirmando(false)
      avisar('Sala encerrada. Os dados de exemplo foram apagados.')
      aoEncerrar()
    },
  })

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      avisar('Link copiado')
      window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      avisar('Não foi possível copiar. Selecione o link e copie manualmente.', 'erro')
    }
  }

  return (
    <section className="grid items-center gap-10 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 lg:py-8">
      <div className="mx-auto w-full max-w-[min(100%,34rem,68vh)] rounded-3xl bg-white p-5 shadow-2xl sm:p-8">
        <QRCodeSVG
          value={link}
          size={512}
          level="M"
          fgColor="#14213d"
          bgColor="#ffffff"
          title="QR code para entrar na sala de apresentação"
          className="block h-auto w-full"
        />
      </div>

      <div className="min-w-0">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-[0.16em] text-brand-400 uppercase">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
          </span>
          Sala aberta
        </p>
        <h1 className="text-4xl leading-tight font-bold sm:text-5xl xl:text-6xl">Aponte a câmera do celular</h1>
        <p className="mt-4 text-lg text-navy-100/80 sm:text-xl">
          Entre sem cadastro e escolha ser professor ou aluno.
        </p>

        <div className="mt-8 flex flex-col gap-2 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 px-2 font-mono text-base break-all text-white sm:text-lg">
            {link}
          </p>
          <Botao
            variante="secundario"
            onClick={copiar}
            icone={copiado ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          >
            {copiado ? 'Copiado' : 'Copiar link'}
          </Botao>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 sm:p-5">
            <dt className="flex items-center gap-1.5 text-sm text-navy-100/70">
              <Clock className="size-4" aria-hidden /> Fecha em
            </dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular-nums sm:text-4xl" aria-live="off">
              {formatarRelogio(restante)}
            </dd>
          </div>
          <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 sm:p-5">
            <dt className="flex items-center gap-1.5 text-sm text-navy-100/70">
              <Users className="size-4" aria-hidden /> Entradas
            </dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular-nums sm:text-4xl" aria-live="polite">
              {sala.entradas}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={`/sala/${sala.token}`}
            target="_blank"
            rel="noopener"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-500 px-5 text-base font-medium text-white transition-colors hover:bg-brand-600"
          >
            <ExternalLink className="size-4" aria-hidden />
            Entrar eu mesmo
            <span className="sr-only">(abre em nova aba)</span>
          </a>
          <Botao
            tamanho="lg"
            className="bg-transparent text-white ring-1 ring-white/25 ring-inset hover:bg-white/10"
            icone={<Power className="size-4" aria-hidden />}
            onClick={() => setConfirmando(true)}
          >
            Encerrar sala
          </Botao>
        </div>

        {avisoDoLink() && (
          <p className="mt-8 flex items-start gap-2 rounded-lg bg-brand-500/15 p-3 text-xs leading-relaxed text-brand-100">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {avisoDoLink()}
          </p>
        )}
      </div>

      <Modal
        aberto={confirmando}
        aoFechar={() => !encerrar.isPending && setConfirmando(false)}
        titulo="Encerrar a sala?"
        largura="sm"
        rodape={
          <>
            <Botao variante="secundario" onClick={() => setConfirmando(false)} disabled={encerrar.isPending}>
              Cancelar
            </Botao>
            <Botao variante="perigo" carregando={encerrar.isPending} onClick={() => encerrar.mutate()}>
              Encerrar sala
            </Botao>
          </>
        }
      >
        <p className="text-sm text-ink-600">
          Todos que entraram por este link saem na hora e os dados de exemplo são apagados. Para apresentar de novo, é
          só gerar outra sala.
        </p>
        {encerrar.isError && (
          <div className="mt-3">
            <CaixaErro>{mensagemDeErro(encerrar.error)}</CaixaErro>
          </div>
        )}
      </Modal>
    </section>
  )
}
