#!/usr/bin/env bash
# Copia banco e arquivos do AulaHub (volume do Docker) para backups/aulahub-<data>.tar.gz.
# Restaurar: docker compose down && docker run --rm -v <projeto>_aulahub-data:/data -v "$PWD/backups":/b alpine \
#   sh -c 'rm -rf /data/* && tar -xzf /b/<arquivo>.tar.gz -C /data'
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
projeto=$(docker compose config --format json | python3 -c 'import sys,json;print(json.load(sys.stdin)["name"])' 2>/dev/null || basename "$PWD")
arquivo="aulahub-$(date +%Y%m%d-%H%M%S).tar.gz"
docker run --rm -v "${projeto}_aulahub-data:/data:ro" -v "$PWD/backups:/b" alpine:3.22 \
  tar -czf "/b/$arquivo" -C /data .
echo "Backup salvo em backups/$arquivo"

# Mantém só os 7 mais recentes.
ls -1t backups/aulahub-*.tar.gz 2>/dev/null | tail -n +8 | xargs -r rm -f
