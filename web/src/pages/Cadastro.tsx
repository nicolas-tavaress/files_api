import { useMutation } from '@tanstack/react-query'
import { Check, GraduationCap, Presentation } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, mensagemDeErro } from '../api/errors'
import type { Papel } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { PainelMarca } from '../components/apresentacao/PainelMarca'
import { Logo } from '../components/Logo'
import { Botao, CaixaErro, Campo, Input, cx } from '../components/ui'

type CampoForm = 'nome' | 'email' | 'senha' | 'papel'
type Erros = Partial<Record<CampoForm, string>>

const PERFIS: { papel: Papel; titulo: string; descricao: string; icone: typeof Presentation }[] = [
  { papel: 'PROFESSOR', titulo: 'Professor', descricao: 'Crio turmas e publico materiais', icone: Presentation },
  { papel: 'ALUNO', titulo: 'Aluno', descricao: 'Acesso e baixo os materiais', icone: GraduationCap },
]

function validar(nome: string, email: string, senha: string, papel: Papel | null): Erros {
  const e: Erros = {}
  if (nome.trim().length < 3) e.nome = 'Informe seu nome completo.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = 'Informe um email válido.'
  if (senha.length < 6) e.senha = 'A senha precisa ter pelo menos 6 caracteres.'
  if (!papel) e.papel = 'Escolha um perfil.'
  return e
}

export default function Cadastro() {
  const { cadastrar } = useAuth()
  const navegar = useNavigate()

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [papel, setPapel] = useState<Papel | null>(null)
  const [erros, setErros] = useState<Erros>({})

  const criar = useMutation({
    mutationFn: () => cadastrar({ nome, email, senha, papel: papel! }),
    onSuccess: () => navegar('/turmas', { replace: true }),
    onError: (err) => {
      if (err instanceof ApiError && err.errors?.length) {
        const doServidor: Erros = {}
        for (const { field, message } of err.errors) doServidor[field as CampoForm] = message
        setErros(doServidor)
      }
    },
  })

  // Erro geral só quando não foi atribuído a um campo específico.
  const erroGeral =
    criar.isError && !(criar.error instanceof ApiError && criar.error.errors?.length) ? mensagemDeErro(criar.error) : null

  function enviar(e: FormEvent) {
    e.preventDefault()
    const encontrados = validar(nome, email, senha, papel)
    setErros(encontrados)
    if (Object.keys(encontrados).length === 0) criar.mutate()
  }

  const limpar = (c: CampoForm) => setErros((e) => (e[c] ? { ...e, [c]: undefined } : e))

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <PainelMarca />

      <main className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <Logo className="mb-8 lg:hidden" />
          <h1 className="text-2xl font-semibold sm:text-3xl">Criar conta</h1>
          <p className="mt-1 text-sm text-ink-600">Leva menos de um minuto.</p>

          <form onSubmit={enviar} className="mt-8 space-y-4" noValidate>
            {erroGeral && <CaixaErro>{erroGeral}</CaixaErro>}

            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-ink-900">Eu sou</legend>
              <div className="grid grid-cols-2 gap-3">
                {PERFIS.map(({ papel: p, titulo, descricao, icone: Icone }) => {
                  const marcado = papel === p
                  return (
                    <label
                      key={p}
                      className={cx(
                        'relative flex cursor-pointer flex-col gap-2 rounded-xl bg-white p-3 ring-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500 sm:p-4',
                        marcado ? 'ring-2 ring-navy-900' : 'ring-cream-200 hover:ring-navy-700/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="papel"
                        value={p}
                        checked={marcado}
                        onChange={() => {
                          setPapel(p)
                          limpar('papel')
                        }}
                        className="sr-only"
                      />
                      <span
                        className={cx(
                          'flex size-9 items-center justify-center rounded-lg',
                          marcado ? 'bg-navy-900 text-white' : 'bg-cream-100 text-navy-900',
                        )}
                      >
                        <Icone className="size-5" aria-hidden />
                      </span>
                      <span className="text-sm font-semibold text-ink-900">{titulo}</span>
                      <span className="text-xs leading-snug text-ink-600">{descricao}</span>
                      {marcado && (
                        <Check className="absolute top-3 right-3 size-4 text-navy-900" aria-hidden />
                      )}
                    </label>
                  )
                })}
              </div>
              {erros.papel && <p className="mt-1.5 text-xs text-red-700">{erros.papel}</p>}
            </fieldset>

            <Campo rotulo="Nome completo" htmlFor="cad-nome" erro={erros.nome}>
              <Input
                id="cad-nome"
                autoComplete="name"
                value={nome}
                aria-invalid={Boolean(erros.nome)}
                onChange={(e) => {
                  setNome(e.target.value)
                  limpar('nome')
                }}
              />
            </Campo>
            <Campo rotulo="Email" htmlFor="cad-email" erro={erros.email}>
              <Input
                id="cad-email"
                type="email"
                autoComplete="email"
                value={email}
                aria-invalid={Boolean(erros.email)}
                placeholder="voce@escola.edu.br"
                onChange={(e) => {
                  setEmail(e.target.value)
                  limpar('email')
                }}
              />
            </Campo>
            <Campo rotulo="Senha" htmlFor="cad-senha" erro={erros.senha} dica="Mínimo de 6 caracteres.">
              <Input
                id="cad-senha"
                type="password"
                autoComplete="new-password"
                value={senha}
                aria-invalid={Boolean(erros.senha)}
                onChange={(e) => {
                  setSenha(e.target.value)
                  limpar('senha')
                }}
              />
            </Campo>

            <Botao type="submit" tamanho="lg" className="w-full" carregando={criar.isPending}>
              Criar conta
            </Botao>
          </form>

          <p className="mt-6 text-center text-sm text-ink-600">
            Já tem conta?{' '}
            <Link to="/login" className="font-medium text-navy-900 underline-offset-4 hover:underline">
              Entrar
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
