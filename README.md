# AulaHub

Repositório acadêmico de aulas e materiais: o professor publica em poucos cliques, o aluno encontra tudo em um só lugar.

- `web/`: front em React + Vite + TypeScript + Tailwind.
- `api/`: API em Go (net/http, SQLite). Arquivos pequenos ficam no banco (BLOB) e os grandes em disco. Detalhes em [api/README.md](api/README.md).
- `deploy/nginx/`: nginx que serve o front e faz proxy de `/api/` para a API, com HTTPS (Let's Encrypt) na VM.

```
navegador ──► nginx ──► /          front compilado (web/dist)
                   └──► /api/v1/*  api (Go) ──► volume: SQLite (dados + arquivos ≤ 10 MiB) + disco (arquivos maiores)
```

Contas de exemplo: `prof@aulahub.dev` e `aluno@aulahub.dev`, senha `aulahub123`.

## Rodar em qualquer lugar (Docker)

Só precisa de Docker. Sobem dois containers, `nginx` e `api`, com banco e arquivos num volume.

```bash
docker compose up -d --build     # ou: make docker
```

Abra http://localhost:8080. Outros aparelhos na mesma rede Wi-Fi usam `http://<ip-desta-máquina>:8080`.

## Apresentar com link público

Grátis, sem conta e sem configurar roteador: um túnel da Cloudflare dá um link HTTPS que abre em qualquer celular, inclusive no 4G.

```bash
./scripts/apresentar.sh          # ou: make apresentar
```

O script mostra algo como `https://palavras-aleatorias.trycloudflare.com`. Abra `<link>/apresentar`, gere a sala e projete o QR code. Quem ler o QR entra como Professor ou Aluno visitante, sem cadastro, com dados de exemplo só daquela sala.

- O link muda a cada vez que o túnel sobe e só funciona com a máquina ligada.
- Os dados ficam no volume. Para parar: `docker compose --profile tunel down`.

## Deixar no ar de graça

Para uso contínuo, com endereço fixo e HTTPS, use uma VM gratuita da Oracle Cloud (Always Free): veja o [passo a passo](docs/oracle-free.md). Lá roda o mesmo compose. O nginx atende nas portas 80 e 443, e o container `certbot` obtém e renova o certificado do Let's Encrypt:

```bash
# .env na VM
DOMINIO=<ip-com-hifens>.sslip.io
AULAHUB_SEED=false
PORTA_HTTP=80
PORTA_HTTPS=443
```

```bash
docker compose --profile servidor up -d --build
```

Antes de atualizar, faça backup de banco e arquivos com `./scripts/backup.sh` (ou `make backup`).

### Deploy automático

Cada push no `main` roda os testes, publica as imagens no GitHub Container Registry e atualiza a VM por SSH, com backup antes e health check depois. Configuração, secrets e rollback: [docs/deploy.md](docs/deploy.md).

## Acessibilidade em Libras

Todas as telas têm o botão do [VLibras](https://vlibras.gov.br), a ferramenta gratuita do governo federal. Ele fica fixo à direita, no meio da tela. A pessoa clica no botão, seleciona um texto (título de disciplina, descrição de aula, informação de material, instrução do portal) e um avatar traduz para Libras. O uso é opcional.

- Fica só na interface (`web/src/lib/vlibras.ts`), sem mudar a API nem o banco, como pede o plano do projeto.
- A política de segurança (CSP) do nginx e da API libera apenas os domínios do VLibras (`vlibras.gov.br`, `*.vlibras.gov.br` e `cdn.jsdelivr.net`).
- Na tela projetada do modo apresentação (`/apresentar`) o botão fica escondido para não cobrir o QR code. Quem entra pelo QR tem o botão no próprio celular.
- Sem acesso aos servidores do VLibras, o portal funciona normalmente, só sem o botão.

## Desenvolvimento

Requisitos: Go 1.27+ e Node 22+ (ou Bun).

```bash
make dev        # API em :8080 + Vite em :5173 com proxy /api
make test       # go vet, go test e typecheck do front
```

Só o front, sem servidor (dados ficam no navegador): `cd web && VITE_API_MODE=mock bun run dev`.

### Variáveis do compose (`.env`)

| Variável | Padrão | Para quê |
|---|---|---|
| `DOMINIO` | vazio | vazio = nginx só em HTTP; preenchido = HTTPS com Let's Encrypt para esse domínio |
| `PORTA_HTTP` / `PORTA_HTTPS` | `8080` / `8443` | portas do nginx na máquina; na VM, `80` e `443` |

### Variáveis da API

| Variável | Padrão | Para quê |
|---|---|---|
| `AULAHUB_ADDR` | `:8080` | endereço de escuta |
| `AULAHUB_DATA_DIR` | `./data` (`/data` no container) | banco, arquivos e `jwt.secret` |
| `AULAHUB_WEB_DIR` | vazio | pasta do front compilado, para rodar sem nginx; no Docker quem serve o front é o nginx |
| `AULAHUB_JWT_SECRET` | gerado e salvo em `jwt.secret` | segredo das sessões |
| `AULAHUB_TRUST_PROXY` | `false` (`true` no compose) | IP do cliente via nginx ou túnel, para o limite de salas |
| `AULAHUB_SEED` | `true` | `false` = banco começa vazio, sem as contas de exemplo |
| `AULAHUB_MAX_UPLOAD_BYTES` | 1 GiB | tamanho máximo de cada envio |
| `AULAHUB_BLOB_MAX_BYTES` | 10 MiB | arquivos até esse tamanho ficam **no banco** (BLOB); maiores, no disco ([detalhes](api/README.md#armazenamento-dos-arquivos-híbrido)) |
