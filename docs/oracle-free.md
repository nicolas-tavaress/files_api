# Deixar o AulaHub no ar de graça (Oracle Cloud Always Free)

A Oracle oferece uma VM **Always Free** sem prazo de validade. O cadastro pede um cartão **só para verificação de identidade**: enquanto você usar apenas recursos marcados como *Always Free*, nada é cobrado. Não faça upgrade para conta paga (Pay As You Go).

Resultado: o AulaHub em `https://<seu-ip>.sslip.io`, com HTTPS, ligado 24h, com os dados num volume Docker.

> Sem cartão? Use o [túnel Cloudflare](../README.md#apresentar-com-link-público) num computador que fique ligado (casa, laboratório). Grátis e sem conta, mas o link muda a cada reinício.

## 1. Criar a VM

1. Crie a conta em https://www.oracle.com/cloud/free/ e escolha uma região próxima (ex.: *Brazil East – São Paulo*). A região não muda depois.
2. **Compute → Instances → Create instance**:
   - Image: **Canonical Ubuntu 24.04**.
   - Shape: **Ampere (VM.Standard.A1.Flex)**, 1 OCPU e 6 GB de RAM (selo *Always Free-eligible*). Se faltar capacidade na região, tente de novo mais tarde ou use **VM.Standard.E2.1.Micro**.
   - Networking: deixe criar a VCN padrão e marque **Assign a public IPv4 address**.
   - SSH keys: baixe a chave privada (ou cole a sua pública).
3. Anote o **IP público** da instância.

## 2. Liberar as portas 80 e 443

1. Na instância: **Subnet → Security List padrão → Add Ingress Rules**:
   - Source CIDR `0.0.0.0/0`, protocolo TCP, porta `80`.
   - Source CIDR `0.0.0.0/0`, protocolo TCP, porta `443`.
2. A imagem Ubuntu da Oracle também bloqueia no firewall interno. Pelo SSH:

```bash
ssh -i chave.key ubuntu@<IP>
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 3. Instalar Docker e subir o AulaHub

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

git clone https://github.com/nicolas-tavaress/files_api.git aulahub && cd aulahub
# Troque os pontos do IP por hífens: 129.151.10.20 -> 129-151-10-20.sslip.io
DOMINIO=129-151-10-20.sslip.io docker compose --profile servidor up -d --build
```

O primeiro build leva alguns minutos. O Caddy obtém o certificado HTTPS sozinho. Abra `https://129-151-10-20.sslip.io`.

> `sslip.io` é um DNS gratuito que resolve `<ip>.sslip.io` para o próprio IP, sem cadastro. Se quiser um nome fixo, crie um subdomínio grátis no https://www.duckdns.org apontando para o IP e use `DOMINIO=aulahub.duckdns.org`.

Para não precisar repetir `DOMINIO`, crie um arquivo `.env` na pasta:

```
DOMINIO=129-151-10-20.sslip.io
```

## 4. Atualizar, backup e logs

```bash
cd aulahub
./scripts/backup.sh                      # banco + arquivos em backups/
git pull
docker compose --profile servidor up -d --build
docker compose logs -f app               # logs da API
```

Os dados ficam no volume `aulahub_aulahub-data` e sobrevivem a atualizações e reinícios. A VM religa os containers sozinha (`restart: unless-stopped`).

## Contas e dados

- Na primeira subida o banco recebe dados de exemplo e as contas `prof@aulahub.dev` / `aluno@aulahub.dev` (senha `aulahub123`). Essa senha é pública: qualquer um pode entrar nessas contas. Para uso real, suba a primeira vez com `AULAHUB_SEED=false` no `.env` (banco vazio; cada pessoa cria a própria conta). O modo apresentação continua com seus dados de exemplo.
- O modo apresentação (`/apresentar`) cria salas temporárias isoladas; os dados delas somem ao encerrar ou em 3 horas.
