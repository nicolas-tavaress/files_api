# syntax=docker/dockerfile:1
# Duas imagens finais:
#   --target api    -> API em Go (sem front)
#   --target nginx  -> nginx com o front compilado + proxy /api para a API

# 1) Front: React + Vite -> web/dist
FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npx tsc -b && npx vite build

# 2) API: binário Go estático (SQLite puro Go, sem CGO)
FROM golang:1.27-alpine AS build-api
WORKDIR /src/api
COPY api/go.mod api/go.sum ./
RUN go mod download
COPY api/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/aulahub ./cmd/server

# 3) nginx: front estático + proxy reverso + HTTPS (Let's Encrypt)
FROM nginx:1.29-alpine AS nginx
RUN apk add --no-cache openssl && rm -f /etc/nginx/conf.d/default.conf
COPY deploy/nginx/comum.conf deploy/nginx/seguranca.conf deploy/nginx/http.conf deploy/nginx/https.conf.template /etc/nginx/aulahub/
COPY deploy/nginx/40-aulahub.sh /docker-entrypoint.d/40-aulahub.sh
COPY --from=web /src/web/dist /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1

# 4) API (imagem padrão)
FROM alpine:3.22 AS api
RUN adduser -D -H -u 10001 aulahub && mkdir -p /data && chown aulahub /data
COPY --from=build-api /out/aulahub /usr/local/bin/aulahub
ENV AULAHUB_ADDR=:8080 \
    AULAHUB_DATA_DIR=/data
USER aulahub
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/api/v1/health >/dev/null || exit 1
ENTRYPOINT ["aulahub"]
