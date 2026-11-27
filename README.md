# AulaHub

Repositório acadêmico de aulas e materiais: o professor publica em poucos cliques, o aluno encontra tudo em um só lugar.

- `web/` — front em React + Vite + TypeScript + Tailwind.
- `api/` — API em Go (net/http, SQLite, arquivos em disco). Detalhes em [api/README.md](api/README.md).

## Rodar

Requisitos: Go 1.27+ e Node 22+ (ou Bun).

```bash
make dev        # API em :8080 + front em :5173 (Ctrl+C encerra os dois)
```

Abra http://localhost:5173. Contas de teste: `prof@aulahub.dev` e `aluno@aulahub.dev`, senha `aulahub123`.

Separado: `make api` e `make web`. Testes: `make test`.

Só o front, sem servidor (dados ficam no navegador):

```bash
cd web && VITE_API_MODE=mock bun run dev
```

## Modo apresentação

Para demonstrar o sistema sem pedir cadastro:

1. Abra o front **pelo endereço de rede** do computador (o `Network` que o Vite mostra, ex.: `http://192.168.0.10:5173`), não por `localhost` — o celular precisa alcançar esse endereço.
2. Vá em `/apresentar` e gere a sala. Aparece um QR code e o link.
3. Quem ler o QR entra como Professor ou Aluno visitante, com dados de exemplo só daquela sala.
4. A sala fecha em 3 horas ou ao clicar em “Encerrar sala”; os dados dela são apagados.

Se o front estiver atrás de outro endereço (túnel, hospedagem), defina `VITE_PUBLIC_URL` para o QR usar esse endereço.
