import type { PessoaResumo, TurmaDetalhe } from '../../api/types'
import { Cartao } from '../ui'
import { plural } from './CartaoTurma'

function iniciais(nome: string) {
  return nome
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function ListaPessoas({ pessoas, destaque }: { pessoas: PessoaResumo[]; destaque?: boolean }) {
  return (
    <ul className="divide-y divide-cream-200">
      {pessoas.map((p) => (
        <li key={p.id} className="flex items-center gap-3 px-4 py-3">
          <span
            className={
              destaque
                ? 'flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-semibold text-white'
                : 'flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-100 text-sm font-semibold text-navy-900'
            }
            aria-hidden
          >
            {iniciais(p.nome)}
          </span>
          <span className="min-w-0 truncate text-sm font-medium text-ink-900">{p.nome}</span>
        </li>
      ))}
    </ul>
  )
}

function Titulo({ children, contagem }: { children: string; contagem: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-cream-200 px-4 py-3">
      <h2 className="font-display text-base font-semibold text-ink-900">{children}</h2>
      <span className="text-sm text-ink-600">{contagem}</span>
    </div>
  )
}

export function AbaPessoas({ turma }: { turma: TurmaDetalhe }) {
  return (
    <section aria-label="Pessoas" className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Cartao>
        <Titulo contagem={plural(turma.professores.length, 'professor', 'professores')}>Professores</Titulo>
        <ListaPessoas pessoas={turma.professores} destaque />
      </Cartao>

      <Cartao>
        <Titulo contagem={plural(turma.totalAlunos, 'aluno', 'alunos')}>Alunos</Titulo>
        {turma.alunos ? (
          turma.alunos.length ? (
            <ListaPessoas pessoas={[...turma.alunos].sort((a, b) => a.nome.localeCompare(b.nome))} />
          ) : (
            <p className="px-4 py-6 text-sm text-ink-600">
              Nenhum aluno ainda. Compartilhe o código de convite para que eles entrem na turma.
            </p>
          )
        ) : (
          <p className="px-4 py-6 text-sm text-ink-600">
            Esta turma tem {plural(turma.totalAlunos, 'aluno matriculado', 'alunos matriculados')}. A lista de nomes
            é visível só para os professores.
          </p>
        )}
      </Cartao>
    </section>
  )
}
