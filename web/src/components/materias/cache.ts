import type { QueryClient } from '@tanstack/react-query'

/** Invalida listas e contagens de matérias da turma. */
export function invalidarMaterias(qc: QueryClient, turmaId: string, materiaId?: string) {
  qc.invalidateQueries({ queryKey: ['materias', turmaId] })
  qc.invalidateQueries({ queryKey: ['turma', turmaId] })
  qc.invalidateQueries({ queryKey: ['turmas'] })
  if (materiaId) qc.invalidateQueries({ queryKey: ['materia', materiaId] })
}
