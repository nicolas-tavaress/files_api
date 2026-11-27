# Deploy automático (CI/CD)

Todo push no `main` passa por `.github/workflows/ci-cd.yml`:

```
push no main ─► ci (go vet/test, tsc, vite build)
             └► imagens: build e push no GHCR
                  ghcr.io/nicolas-tavaress/aulahub-api:<sha> e :latest
                  ghcr.io/nicolas-tavaress/aulahub-nginx:<sha> e :latest
             └► deploy: SSH na VM ─► git pull ─► backup ─► docker compose pull ─► up -d ─► health check
```

Pull requests só rodam o `ci`. Na aba *Actions* também dá para disparar tudo à mão, com *Run workflow*.

A VM não compila nada: só baixa as imagens prontas e reinicia os containers, o que leva cerca de 1 minuto.

## Configuração (uma vez)

1. **Chave de deploy.** Use uma chave só para o GitHub Actions, separada da sua chave pessoal. A pública vai no `~/.ssh/authorized_keys` da VM e a privada vai no secret `VM_SSH_KEY`.
2. **Secrets** do repositório, em *Settings → Secrets and variables → Actions → New repository secret*:

   | Secret | Valor |
   |---|---|
   | `VM_HOST` | IP público da VM, ex.: `134.65.231.254` |
   | `VM_USER` | `ubuntu` |
   | `VM_SSH_KEY` | conteúdo **inteiro** da chave privada de deploy, incluindo as linhas `-----BEGIN/END OPENSSH PRIVATE KEY-----` |
   | `VM_DOMINIO` | o mesmo `DOMINIO` do `.env` da VM, ex.: `134-65-231-254.sslip.io` |

   Sem esses secrets, o job de deploy mostra um aviso e é pulado. O CI e as imagens funcionam mesmo assim.
3. **Pacotes públicos no GHCR.** Depois do primeiro push, abra *github.com/nicolas-tavaress → Packages*. Em `aulahub-api` e em `aulahub-nginx`, vá em *Package settings → Change visibility → Public*. Assim a VM baixa as imagens sem precisar de login. Se o deploy falhar com `denied` ou `unauthorized` no `docker compose pull`, é esse passo que falta.

A VM precisa já ter o projeto em `~/aulahub`, com o `.env` (veja [oracle-free.md](oracle-free.md)). O deploy não mexe no `.env`.

## Voltar para uma versão anterior

Cada deploy grava a versão em uso em `~/aulahub/.deploy-tag`. Para voltar, use o SHA de um commit anterior, que aparece na aba *Actions* ou no `git log`:

```bash
cd ~/aulahub
AULAHUB_TAG=<sha-anterior> docker compose --profile servidor up -d --no-build
```

Se o problema estiver nos dados, restaure o backup mais recente de `~/aulahub/backups/`. O deploy faz um backup antes de cada atualização e guarda os 7 mais recentes. Os comandos de restauração estão no começo de `scripts/backup.sh`.

## Rodar localmente

Nada muda: `docker compose up -d --build` constrói as imagens na sua máquina. Elas recebem o nome do GHCR, mas só ficam na sua máquina.
