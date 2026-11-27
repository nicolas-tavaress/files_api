.PHONY: dev api web test build docker apresentar backup

export PATH := $(HOME)/.local/go/bin:$(HOME)/go/bin:$(PATH)

dev:   ## API + front juntos
	./scripts/dev.sh

api:   ## só a API (:8080)
	cd api && go run ./cmd/server

web:   ## só o front (:5173), com proxy /api → :8080
	cd web && npx vite

test:  ## testes da API e typecheck do front
	cd api && go vet ./... && go test ./...
	cd web && npx tsc -b

build: ## binário da API e build do front
	cd api && go build -o bin/aulahub ./cmd/server
	cd web && npx vite build

docker: ## sobe o container em http://localhost:8080
	docker compose up -d --build

apresentar: ## container + link público (Cloudflare) para a apresentação
	./scripts/apresentar.sh

backup: ## copia banco e arquivos do container para backups/
	./scripts/backup.sh
