#!/usr/bin/env bash
# Sobe o AulaHub + túnel Cloudflare e mostra o link público para a apresentação.
# Grátis e sem conta. O link muda a cada vez e funciona enquanto esta máquina estiver ligada.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose --profile tunel up -d --build

echo "Aguardando o link público..."
for _ in $(seq 1 60); do
  url=$(docker compose logs tunel 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)
  if [ -n "$url" ]; then
    echo
    echo "  AulaHub no ar:      $url"
    echo "  Modo apresentação:  $url/apresentar"
    echo
    echo "Para parar: docker compose --profile tunel down   (os dados ficam guardados)"
    exit 0
  fi
  sleep 2
done
echo "O túnel não respondeu. Veja: docker compose logs tunel" >&2
exit 1
