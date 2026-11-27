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

   *Source Port Range* é a porta do lado de quem acessa, que o navegador escolhe ao acaso: deixe vazio. *Destination Port Range* é a porta da VM onde o nginx atende. A regra da porta 22 (SSH) já vem criada.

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

Todos os comandos abaixo rodam **dentro da VM**: o prompt deve mostrar `ubuntu@...:~$`.

### 4.0 Aumentar o disco (opcional)

O disco padrão tem cerca de 47 GB. Dá para aumentar sem custo até 200 GB, somando todos os discos. Com 100 GB, sobram uns 85 GB para banco e arquivos, o que basta para um semestre inteiro de materiais.

1. No console: *Compute → Instances → (instância) → Boot volume → Edit*, escolha o tamanho (ex.: 100 GB) e salve.
2. Na VM, faça o Linux enxergar o espaço novo:

```bash
sudo dd iflag=direct if=/dev/oracleoci/oraclevda of=/dev/null count=1
echo 1 | sudo tee /sys/class/block/sda/device/rescan
sudo growpart /dev/sda 1 && sudo resize2fs /dev/sda1
df -h /    # o tamanho de / deve mostrar o novo valor
```

### 4.1 Swap (só na VM.Standard.E2.1.Micro)

Com 1 GB de RAM, o build do Docker fica sem memória. Crie 4 GB ou mais de swap. Ele usa o disco grátis e não gera custo. No A1 não precisa.

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -m    # a linha "Swap" deve mostrar ~4096
```

### 4.2 Instalar o Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

O `exit` é necessário: só numa nova conexão o usuário passa a fazer parte do grupo `docker`. Conecte de novo (`ssh -i <chave> ubuntu@<IP>`) e confira com `docker ps`, que deve mostrar uma tabela vazia, sem "permission denied".

### 4.3 Baixar o projeto e configurar

```bash
git clone https://github.com/nicolas-tavaress/files_api.git aulahub && cd aulahub
printf 'DOMINIO=<ip-com-hifens>.sslip.io\nAULAHUB_SEED=false\nPORTA_HTTP=80\nPORTA_HTTPS=443\n' > .env
cat .env
```

- `DOMINIO`: o IP público com hífens no lugar dos pontos. Por exemplo, `129.151.10.20` vira `129-151-10-20.sslip.io`. O `sslip.io` é um DNS gratuito que resolve esse nome para o próprio IP, sem cadastro. Para um nome fixo, crie um subdomínio grátis no https://www.duckdns.org apontando para o IP e use `DOMINIO=aulahub.duckdns.org`.
- `PORTA_HTTP=80` e `PORTA_HTTPS=443`: o nginx atende nas portas padrão da web. Sem elas, ele usaria 8080 e 8443, que estão fechadas na VM.
- `AULAHUB_SEED=false`: o banco começa vazio, sem as contas de exemplo, cuja senha está publicada neste repositório. Cada pessoa cria a própria conta. O modo apresentação continua com os dados de exemplo.

### 4.4 Subir

```bash
docker compose --profile servidor up -d --build
docker compose logs -f        # Ctrl+C para sair dos logs; o app continua rodando
```

O build leva de 10 a 20 minutos na Micro e de 3 a 5 no A1. Quando terminar:

```bash
docker compose --profile servidor ps   # api e nginx "healthy", certbot "Up"
```

### 4.5 Testar

Abra `https://<ip-com-hifens>.sslip.io`. O certbot pede o certificado ao Let's Encrypt assim que o nginx sobe, e o nginx passa a usá-lo em até 1 minuto. Antes disso, o navegador mostra um aviso de certificado não confiável: é um certificado temporário que o nginx gera para conseguir subir. Espere 1 minuto e recarregue.

Se não abrir:
- A security list da VCN tem as regras de entrada 80 e 443 (passo 1.4)?
- Em `sudo iptables -S INPUT`, os `ACCEPT` das portas 80 e 443 aparecem **antes** do `REJECT`?
- `docker compose logs certbot` mostra algum erro? O certificado só sai se a porta 80 estiver aberta para a internet. Depois de uma falha, o certbot tenta de novo a cada 15 minutos.
- `docker compose logs nginx` deve mostrar `certificado mudou (/etc/letsencrypt/live/...)` quando o certificado real chegar.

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
