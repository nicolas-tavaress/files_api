#!/usr/bin/env bash
# Sobe a API em Go (:8080) e o front (Vite, :5173) juntos. Ctrl+C encerra os dois.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/go/bin:$HOME/go/bin:$PATH"

command -v go >/dev/null || { echo "Go não encontrado. Instale o Go (go.dev/dl) ou adicione ~/.local/go/bin ao PATH."; exit 1; }
[ -d web/node_modules ] || (cd web && (command -v bun >/dev/null && bun install || npm install))

trap 'kill 0' EXIT INT TERM
(cd api && go run ./cmd/server) &
(cd web && npx vite) &
wait
