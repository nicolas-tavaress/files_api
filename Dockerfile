# syntax=docker/dockerfile:1

# 1) Front: React + Vite -> web/dist
FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npx tsc -b && npx vite build

# 2) API: binário Go estático (SQLite puro Go, sem CGO)
FROM golang:1.27-alpine AS api
WORKDIR /src/api
COPY api/go.mod api/go.sum ./
RUN go mod download
COPY api/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/aulahub ./cmd/server

# 3) Imagem final: binário + front, usuário sem privilégios
FROM alpine:3.22
RUN adduser -D -H -u 10001 aulahub && mkdir -p /data && chown aulahub /data
COPY --from=api /out/aulahub /usr/local/bin/aulahub
COPY --from=web /src/web/dist /app/web
ENV AULAHUB_ADDR=:8080 \
    AULAHUB_DATA_DIR=/data \
    AULAHUB_WEB_DIR=/app/web
USER aulahub
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/api/v1/health >/dev/null || exit 1
ENTRYPOINT ["aulahub"]
