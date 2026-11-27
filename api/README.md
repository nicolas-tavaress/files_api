# AulaHub API (Go)

API HTTP do AulaHub. Substitui o mock do front (`web/src/api/mock`) com as mesmas regras de negócio.
Usa Go puro (`net/http`), SQLite sem CGO (`modernc.org/sqlite`), bcrypt e JWT HS256.

## Rodar

```sh
export PATH=$HOME/.local/go/bin:$PATH
cd api
AULAHUB_JWT_SECRET=troque-isto go run ./cmd/server
go vet ./... && go test ./...
```

Se o banco estiver vazio, o servidor cria os dados de exemplo:
- `prof@aulahub.dev` / `aulahub123`
- `aluno@aulahub.dev` / `aulahub123`

## Variáveis

| Variável | Padrão | Uso |
|---|---|---|
| `AULAHUB_ADDR` | `:8080` | Endereço em que o servidor escuta |
| `AULAHUB_DATA_DIR` | `./data` | Banco em `aulahub.db`, arquivos grandes em `arquivos/<espaço>/<anexoId>`, temporários em `tmp/`, segredo em `jwt.secret` |
| `AULAHUB_JWT_SECRET` | gerado e salvo em `jwt.secret` | Segredo dos tokens |
| `AULAHUB_BLOB_MAX_BYTES` | `10485760` (10 MiB) | Anexos até esse tamanho ficam no banco (BLOB); maiores, no disco. `0` = tudo no disco |
| `AULAHUB_CORS_ORIGINS` | vazio | Origens separadas por vírgula. Vazio desliga o CORS (o front usa o proxy do Vite) |
| `AULAHUB_MAX_UPLOAD_BYTES` | `1073741824` | Tamanho máximo do corpo de cada envio multipart |

## Armazenamento dos arquivos (híbrido)

- Metadados de todo anexo ficam na tabela `anexos`: nome original, MIME (definido pela extensão e conferido pelo conteúdo real), tamanho, data e `armazenamento` (`BANCO` ou `DISCO`).
- Arquivos de até `AULAHUB_BLOB_MAX_BYTES` têm os bytes na tabela `anexo_blobs` (BLOB). Eles são gravados na mesma transação do material e apagados junto com ele (`ON DELETE CASCADE`).
- Arquivos maiores vão para `arquivos/<espaço>/<anexoId>`, para não pesar na memória nem inflar o banco (o SQLite limita cada BLOB a 1 GB).
- O download é igual nos dois casos (`Content-Type`, `Content-Disposition` e `Range`). Anexos criados antes da migração `002_blobs.sql` continuam no disco.

## Endpoints (`/api/v1`)

Erros saem em Problem Details (`application/problem+json`) com os campos `detail`, `code` e `errors[]`.
Toda resposta leva `X-Correlation-Id`. As rotas autenticadas pedem `Authorization: Bearer <token>`.

- `GET /health`
- `POST /auth/cadastro`, `POST /auth/login`, `GET /auth/sessao`, `POST /auth/trocar-papel`
- `POST /salas` (público; até 10 por IP por hora, depois 429 `LIMITE` com `Retry-After`)
  - A resposta traz `chaveApresentador`, que só aparece nessa resposta.
- `GET /salas/{token}`, `POST /salas/{token}/entrar`
- `POST /salas/{token}/encerrar` (pede o header `X-Chave-Apresentador`)
- `GET|POST /turmas`, `GET|PUT /turmas/{id}`, `POST /turmas/entrar`
  - O corpo de `POST`/`PUT` é `{nome, periodo}`. A turma traz `totalMaterias` (número de matérias) e `totalMateriais` (materiais visíveis em todas as matérias).
- `GET|POST /turmas/{id}/materias`: matérias da turma, em ordem de nome
  - O corpo do `POST` é `{nome, descricao?}`. O nome tem de 2 a 120 caracteres e não pode repetir na turma, sem diferenciar maiúsculas de minúsculas (senão 409). A descrição vai até 2.000 caracteres. Só professores da turma podem criar.
- `GET|PUT|DELETE /materias/{id}`: o `GET` devolve a matéria com a `turma` (`id`, `nome`, `periodo`)
  - O `DELETE` devolve 409 se a matéria tiver material publicado. Sem publicado, ele apaga as aulas, os materiais e os anexos da matéria, no banco e no disco.
- `GET|POST /materias/{id}/aulas`, `PUT|DELETE /aulas/{id}` (o número da aula é único por matéria)
- `GET /materias/{id}/materiais?aulaId=&tipo=&status=&q=`
- `POST /materias/{id}/materiais`: multipart com os campos `aulaId` (precisa ser uma aula da mesma matéria), `tipo`, `titulo`, `descricao`, `linkExterno` e `acao`, e N partes `arquivos`
- `GET|PUT|DELETE /materiais/{id}`, `POST /materiais/{id}/publicar`, `POST /materiais/{id}/arquivar`
- `POST /materiais/{id}/anexos` (multipart `arquivos`), `DELETE /materiais/{id}/anexos/{anexoId}`
- `GET /anexos/{id}/download`
- `GET /busca?q=`: busca global, sem acento e sem diferenciar maiúsculas, em turmas (nome), matérias (nome e descrição) e materiais (título, descrição e nomes dos anexos)
  - Devolve um array de `{tipo, id, titulo, caminho, tipoMaterial?, status?}` com `tipo` `TURMA`, `MATERIA` ou `MATERIAL`. O `caminho` é o período (turma), o nome da turma (matéria) ou `Turma › Matéria` (material).
  - Só entra o que a pessoa vê: turmas com vínculo no espaço do token; o aluno só recebe material `PUBLICADO`, e `status` só vem para professor.
  - Ordem: turmas, matérias e materiais; em cada grupo, primeiro os títulos que começam com o termo, depois ordem alfabética. No máximo 20 resultados (até 5 turmas e 7 matérias). Termo com menos de 2 caracteres devolve `[]`.

## Turmas, matérias, aulas e materiais

Uma turma tem nome e período e contém matérias. As aulas e os materiais pertencem a uma matéria e guardam também o `turmaId`.
O acesso depende só do vínculo com a turma: os professores dela gerenciam todas as matérias e os alunos veem todas.
Sem vínculo, a resposta é 404. Se um aluno tenta uma ação de professor, a resposta é 403.

A migração `003_materias.sql` converte bancos antigos: cada turma ganha uma matéria com o nome da antiga `disciplina`, e as aulas e os materiais dela passam para essa matéria.
O migrador roda cada migração numa conexão com `foreign_keys` desligado, porque é assim que o SQLite manda reconstruir tabelas.
Antes do `COMMIT`, ele roda `PRAGMA foreign_key_check` e desfaz a migração se houver violação.

## Isolamento

Toda tabela de domínio tem a coluna `espaco`: vazio para o espaço principal, ou o token da sala.
O espaço vem do JWT (claim `esp`) e toda consulta filtra por ele.

Uma sala dura 3 horas. Um job roda a cada minuto, encerra as salas vencidas e apaga os dados e os arquivos delas.
