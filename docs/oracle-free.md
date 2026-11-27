# Deixar o AulaHub no ar de graça (Oracle Cloud Always Free)

A Oracle oferece uma VM **Always Free** sem prazo de validade. O cadastro pede um cartão **só para verificação de identidade**: enquanto você usar apenas recursos marcados como *Always Free*, nada é cobrado. Não faça upgrade para conta paga (Pay As You Go).

Resultado: o AulaHub em `https://<seu-ip>.sslip.io`, com HTTPS, ligado 24h, com os dados num volume Docker.

> Sem cartão? Use o [túnel Cloudflare](../README.md#apresentar-com-link-público) num computador que fique ligado (casa, laboratório). Grátis e sem conta, mas o link muda a cada reinício.

## 0. Custos: como ficar no zero

- Conta nova é **Free Tier**: US$ 300 de crédito por 30 dias (trial) mais os recursos **Always Free**, que não expiram.
- O cartão serve só para verificação. A Oracle só cobra depois de um **upgrade para Pay As You Go**. **Não faça upgrade.**
- Use apenas o que tiver o selo **"Always Free-eligible"** no console, sempre na sua **região home** (a escolhida no cadastro).
- Quando o trial acaba, o que foi pago com o crédito é recolhido e os recursos Always Free continuam. Se as instâncias A1 somarem mais de 2 OCPUs ou 12 GB nesse momento, **todas** as A1 são desativadas e apagadas em 30 dias. Fique dentro do limite desde o início.

| Recurso | Grátis para sempre | Para o AulaHub |
|---|---|---|
| VM Ampere `VM.Standard.A1.Flex` | 2 OCPUs + 12 GB no total (1.500 OCPU-h e 9.000 GB-h/mês) | **1 OCPU, 6 GB** (recomendado) |
| VM AMD `VM.Standard.E2.1.Micro` | até 2, cada uma com 1/8 OCPU e 1 GB | funciona, mas o build do Docker fica muito lento |
| Disco (boot + block) | 200 GB no total, 5 backups | boot padrão (~50 GB) |
| Saída de rede | 10 TB/mês | sobra |
| VCNs | 2 | 1 |

- **Capacity type**: deixe o padrão (on-demand). Não use preemptible, dedicated host nem capacity reservation.
- **Instância ociosa**: a Oracle pode recolher VMs Always Free quando, durante 7 dias, CPU (percentil 95), rede e memória (no A1) ficam abaixo de 20%. Um site pouco usado pode cair nessa regra. Faça backups periódicos (`./scripts/backup.sh`) e guarde-os fora da VM. Se ela for recolhida, recrie seguindo este guia e restaure o backup.
- Para conferir: limites e uso em *Governance & Administration → Tenancy Management → Limits, Quotas and Usage*; custo em *Billing & Cost Management → Cost Analysis*, que deve ficar em zero.

Fontes: [Always Free Resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) e [Oracle Cloud Free Tier](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm).

## 1. Criar a rede (VCN)

O console mostra VCN, sub-rede, gateway e VNIC, mas não é preciso criar cada peça à mão: um assistente cria tudo de uma vez, sem custo.

1. Crie a conta em https://www.oracle.com/cloud/free/ e escolha uma região próxima (ex.: *Brazil East – São Paulo*). A região não pode ser trocada depois.
2. Menu ☰ → **Networking → Virtual cloud networks** → **Start VCN Wizard** → **Create VCN with Internet Connectivity** → *Start VCN Wizard*.
3. Nome: `aulahub-vcn`. Deixe os blocos de IP padrão (VCN `10.0.0.0/16`, pública `10.0.0.0/24`, privada `10.0.1.0/24`) → **Next** → **Create**.
   O assistente cria a VCN, uma sub-rede pública, uma privada, o Internet Gateway, o NAT Gateway, as tabelas de rota e as security lists.
4. Abra a VCN → **Security Lists** → **Default Security List for aulahub-vcn** → **Add Ingress Rules**. Crie duas regras (use **+ Another Ingress Rule** para a segunda):

   | Campo | Regra 1 | Regra 2 |
   |---|---|---|
   | Stateless | desmarcado | desmarcado |
   | Source Type | CIDR | CIDR |
   | Source CIDR | `0.0.0.0/0` | `0.0.0.0/0` |
   | IP Protocol | TCP | TCP |
   | Source Port Range | **vazio** (All) | **vazio** (All) |
   | Destination Port Range | `80` | `443` |
   | Description | HTTP | HTTPS |

   *Source Port Range* é a porta do lado de quem acessa, que o navegador escolhe ao acaso: deixe vazio. *Destination Port Range* é a porta da VM onde o Caddy atende. A regra da porta 22 (SSH) já vem criada.

## 2. Criar a VM

1. **Compute → Instances → Create instance**:
   - Image: **Canonical Ubuntu 24.04**.
   - Shape: **Ampere (VM.Standard.A1.Flex)**, 1 OCPU e 6 GB de RAM (selo *Always Free-eligible*). Se aparecer "Out of host capacity", tente de novo mais tarde ou use **VM.Standard.E2.1.Micro**.
   - Capacity type: **On-demand** (padrão). Boot volume: tamanho padrão.
   - **Networking / Primary VNIC**: *Select existing virtual cloud network* → `aulahub-vcn`; *Subnet* → **public subnet-aulahub-vcn** (a pública, não a privada); marque **Automatically assign public IPv4 address**.
   - SSH keys: baixe a chave privada (ou cole a sua pública).
2. A **VNIC** é a placa de rede da VM; a principal é criada junto com a instância. Na página da instância, confira em *Primary VNIC* o **Public IPv4 address** e anote o IP.

Se a VM ficou sem IP público, quase sempre foi escolhida a sub-rede privada: recrie a instância na sub-rede pública.

## 3. Liberar as portas dentro do Ubuntu

1. As regras da security list (passo 1.4) liberam a rede da Oracle.
2. A imagem Ubuntu da Oracle também bloqueia no firewall interno. Pelo SSH:

```bash
ssh -i chave.key ubuntu@<IP>
# -I INPUT sem número coloca a regra no topo, antes do REJECT da Oracle.
# (Regra depois do REJECT não tem efeito: confira com `sudo iptables -S INPUT`.)
sudo iptables -I INPUT -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 4. Instalar Docker e subir o AulaHub

Na **VM.Standard.E2.1.Micro** (1 GB de RAM) o build do Docker fica sem memória. Crie antes 4 GB de swap; ele usa o disco grátis e não gera custo. No A1 não precisa.

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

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

## 5. Atualizar, backup e logs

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
