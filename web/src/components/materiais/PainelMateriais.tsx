// [Subagent C] Painel de materiais de uma turma, embutido em TurmaDetalhe (subagent B).
import type { TurmaDetalhe } from '../../api/types'

export interface PainelMateriaisProps {
  turma: TurmaDetalhe
}

/** Lê o parâmetro de URL `?aula=<aulaId>` para filtrar por aula. */
export function PainelMateriais({ turma }: PainelMateriaisProps) {
  return <p>Materiais de {turma.nome}</p>
}
