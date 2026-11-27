import { BookOpen, ChevronRight, FileText, GraduationCap, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Turma } from '../../api/types'

export function nomesProfessores(t: Turma): string {
  return t.professores.map((p) => p.nome).join(', ') || 'Sem professor'
}

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function CartaoTurma({ turma }: { turma: Turma }) {
  return (
    <Link
      to={`/turmas/${turma.id}`}
      className="group flex h-full flex-col rounded-xl bg-white p-5 ring-1 ring-cream-200 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-navy-700/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-700"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 font-display text-lg leading-snug font-semibold break-words text-ink-900">{turma.nome}</h2>
        <span className="mt-0.5 shrink-0 rounded-md bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-900">
          {turma.periodo}
        </span>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-600">
        <GraduationCap className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
        <span className="min-w-0 break-words">{nomesProfessores(turma)}</span>
      </p>
      <div className="flex-1" />
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-cream-200 pt-3 text-sm text-ink-600">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="size-4 text-ink-400" aria-hidden />
            {plural(turma.totalMaterias, 'matéria', 'matérias')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4 text-ink-400" aria-hidden />
            {plural(turma.totalAlunos, 'aluno', 'alunos')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="size-4 text-ink-400" aria-hidden />
            {plural(turma.totalMateriais, 'material', 'materiais')}
          </span>
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-navy-900"
          aria-hidden
        />
      </div>
    </Link>
  )
}
