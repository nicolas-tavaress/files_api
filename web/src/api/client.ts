import type {
  Aula,
  AulaInput,
  CadastroInput,
  CriarMaterialInput,
  DownloadAnexo,
  FiltrosMaterial,
  Material,
  MaterialInput,
  Papel,
  SalaApresentacao,
  Sessao,
  Turma,
  TurmaDetalhe,
  TurmaInput,
} from './types'
import { criarClienteHttp } from './http/httpClient'
import { criarClienteMock } from './mock/mockClient'

/**
 * Interface única de acesso a dados. As telas só falam com `api`.
 * Padrão: cliente HTTP da API em Go (`/api/v1`). Com VITE_API_MODE=mock, usa o
 * mock em localStorage + IndexedDB, útil para rodar o front sem servidor.
 *
 * Regras que o mock já aplica (e o backend deve aplicar):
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
  aulas: {
    listar(turmaId: string): Promise<Aula[]>
    criar(turmaId: string, input: AulaInput): Promise<Aula>
    atualizar(id: string, input: AulaInput): Promise<Aula>
    /** Só permitido se a aula não tiver material publicado (409). */
    excluir(id: string): Promise<void>
  }
  materiais: {
    listar(turmaId: string, filtros?: FiltrosMaterial): Promise<Material[]>
    obter(id: string): Promise<Material>
    criar(turmaId: string, input: CriarMaterialInput): Promise<Material>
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
  salas: {
    /** Cria uma sala privada de apresentação (pública: não exige login). */
    criar(): Promise<SalaApresentacao>
    obter(token: string): Promise<SalaApresentacao>
    encerrar(token: string): Promise<void>
  }
}

/** `VITE_API_MODE=mock` roda sem servidor (dados só neste navegador). */
export const modoApi: 'http' | 'mock' = import.meta.env.VITE_API_MODE === 'mock' ? 'mock' : 'http'

export const api: ApiClient = modoApi === 'mock' ? criarClienteMock() : criarClienteHttp()

export { ApiError } from './errors'
