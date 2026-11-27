import type {
  Aula,
  AulaInput,
  CadastroInput,
  CriarMaterialInput,
  DownloadAnexo,
  FiltrosMaterial,
  Material,
  Materia,
  MateriaDetalhe,
  MateriaInput,
  MaterialInput,
  ResultadoBusca,
  Papel,
  SalaApresentacao,
  Sessao,
  Turma,
  TurmaDetalhe,
  TurmaInput,
} from './types'
import { criarClienteHttp } from './http/httpClient'

/**
 * Interface única de acesso a dados. As telas só falam com `api`.
 * Implementada pelo cliente HTTP da API em Go (`/api/v1`).
 *
 * Regras que o backend aplica:
 * - Professor só vê/edita turmas em que leciona; aluno só vê turmas em que está.
 * - Sem vínculo com a turma → erro 404 (não 403).
 * - Aluno só recebe materiais PUBLICADO.
 */
export interface ApiClient {
  auth: {
    cadastrar(input: CadastroInput): Promise<Sessao>
    login(email: string, senha: string): Promise<Sessao>
    logout(): Promise<void>
    /** Sessão salva no navegador, se ainda válida. */
    sessaoAtual(): Sessao | null
    /** Entra numa sala do modo apresentação, sem cadastro. */
    entrarSala(token: string, papel: Papel): Promise<Sessao>
    /** Na sala de apresentação, alterna entre visitante professor e aluno. */
    trocarPapelDemo(papel: Papel): Promise<Sessao>
  }
  turmas: {
    listar(): Promise<Turma[]>
    obter(id: string): Promise<TurmaDetalhe>
    criar(input: TurmaInput): Promise<Turma>
    atualizar(id: string, input: TurmaInput): Promise<Turma>
    entrarPorCodigo(codigo: string): Promise<Turma>
  }
  materias: {
    listar(turmaId: string): Promise<Materia[]>
    obter(id: string): Promise<MateriaDetalhe>
    criar(turmaId: string, input: MateriaInput): Promise<Materia>
    atualizar(id: string, input: MateriaInput): Promise<Materia>
    /** Só sem material publicado (409). Apaga aulas e materiais da matéria. */
    excluir(id: string): Promise<void>
  }
  aulas: {
    listar(materiaId: string): Promise<Aula[]>
    criar(materiaId: string, input: AulaInput): Promise<Aula>
    atualizar(id: string, input: AulaInput): Promise<Aula>
    /** Só permitido se a aula não tiver material publicado (409). */
    excluir(id: string): Promise<void>
  }
  materiais: {
    listar(materiaId: string, filtros?: FiltrosMaterial): Promise<Material[]>
    obter(id: string): Promise<Material>
    criar(materiaId: string, input: CriarMaterialInput): Promise<Material>
    atualizar(id: string, input: MaterialInput): Promise<Material>
    /** RASCUNHO|ARQUIVADO → PUBLICADO. Exige anexo ou linkExterno (422). */
    publicar(id: string): Promise<Material>
    /** PUBLICADO → ARQUIVADO. */
    arquivar(id: string): Promise<Material>
    /** Exclui material em RASCUNHO ou ARQUIVADO (publicado → 409). */
    excluir(id: string): Promise<void>
    adicionarAnexos(id: string, arquivos: File[]): Promise<Material>
    removerAnexo(materialId: string, anexoId: string): Promise<Material>
    baixarAnexo(anexoId: string): Promise<DownloadAnexo>
  }
  /** Busca global (até 20): turmas, matérias e materiais visíveis. q com pelo menos 2 caracteres. */
  busca(q: string): Promise<ResultadoBusca[]>
  salas: {
    /** Cria uma sala privada de apresentação (pública: não exige login). */
    criar(): Promise<SalaApresentacao>
    obter(token: string): Promise<SalaApresentacao>
    encerrar(token: string): Promise<void>
  }
}

export const api: ApiClient = criarClienteHttp()

export { ApiError } from './errors'
