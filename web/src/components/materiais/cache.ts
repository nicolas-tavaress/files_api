import type { QueryClient } from '@tanstack/react-query'
import type { Aula, StatusMaterial } from '../../api/types'

/** Invalida tudo que mostra contagens/listas de materiais da turma. */
export function invalidarMateriais(qc: QueryClient, turmaId: string, materialId?: string) {
  void qc.invalidateQueries({ queryKey: ['materiais', turmaId] })
  void qc.invalidateQueries({ queryKey: ['turma', turmaId] })
  void qc.invalidateQueries({ queryKey: ['aulas', turmaId] })
  void qc.invalidateQueries({ queryKey: ['turmas'] })
  if (materialId) void qc.invalidateQueries({ queryKey: ['material', materialId] })
}

export const rotuloAula = (a: Pick<Aula, 'numero'>) => `Aula ${String(a.numero).padStart(2, '0')}`

export const COR_STATUS: Record<StatusMaterial, 'amarelo' | 'verde' | 'neutro'> = {
  RASCUNHO: 'amarelo',
  PUBLICADO: 'verde',
  ARQUIVADO: 'neutro',
}
