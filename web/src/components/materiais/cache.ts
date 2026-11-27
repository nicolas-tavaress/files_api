import type { QueryClient } from '@tanstack/react-query'
import type { Aula, StatusMaterial } from '../../api/types'

/** Invalida tudo que mostra contagens/listas de materiais da matéria (e da turma dela). */
export function invalidarMateriais(qc: QueryClient, turmaId: string, materiaId: string, materialId?: string) {
  void qc.invalidateQueries({ queryKey: ['materiais', materiaId] })
  void qc.invalidateQueries({ queryKey: ['aulas', materiaId] })
  void qc.invalidateQueries({ queryKey: ['materia', materiaId] })
  void qc.invalidateQueries({ queryKey: ['materias', turmaId] })
  void qc.invalidateQueries({ queryKey: ['turma', turmaId] })
  void qc.invalidateQueries({ queryKey: ['turmas'] })
  if (materialId) void qc.invalidateQueries({ queryKey: ['material', materialId] })
}

export const rotuloAula = (a: Pick<Aula, 'numero'>) => `Aula ${String(a.numero).padStart(2, '0')}`

export const COR_STATUS: Record<StatusMaterial, 'amarelo' | 'verde' | 'neutro'> = {
  RASCUNHO: 'amarelo',
  PUBLICADO: 'verde',
  ARQUIVADO: 'neutro',
}
