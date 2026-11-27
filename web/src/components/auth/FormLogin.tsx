import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { mensagemDeErro } from '../../api/errors'
import { useAuth } from '../../auth/AuthProvider'
import { Botao, CaixaErro, Campo, Input } from '../ui'

export function FormLogin({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const { login } = useAuth()
  const navegar = useNavigate()
  const local = useLocation()
  const destino = (local.state as { de?: string } | null)?.de ?? '/turmas'
  const [senha, setSenha] = useState('')

  const entrar = useMutation({
    mutationFn: () => login(email, senha),
    onSuccess: () => navegar(destino, { replace: true }),
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    entrar.mutate()
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {entrar.isError && <CaixaErro>{mensagemDeErro(entrar.error)}</CaixaErro>}
      <Campo rotulo="Email" htmlFor="login-email">
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="voce@escola.edu.br"
        />
      </Campo>
      <Campo rotulo="Senha" htmlFor="login-senha">
        <Input
          id="login-senha"
          type="password"
          autoComplete="current-password"
          required
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
      </Campo>
      <Botao type="submit" tamanho="lg" className="w-full" carregando={entrar.isPending}>
        Entrar
      </Botao>
    </form>
  )
}
