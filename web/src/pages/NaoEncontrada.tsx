import { Link } from 'react-router-dom'
import { Botao, Vazio } from '../components/ui'

export default function NaoEncontrada() {
  return (
    <div className="mx-auto max-w-md px-4 py-20">
      <Vazio
        titulo="Página não encontrada"
        descricao="O endereço pode estar errado ou você não tem acesso a este conteúdo."
        acao={
          <Link to="/turmas">
            <Botao>Ir para minhas turmas</Botao>
          </Link>
        }
      />
    </div>
  )
}
