#!/bin/sh
# Escolhe a configuração do nginx. Roda antes do nginx subir (docker-entrypoint.d).
#   sem DOMINIO -> HTTP (local e túnel)
#   com DOMINIO -> HTTPS com Let's Encrypt; até o certificado sair, usa um autoassinado
set -eu

DEST=/etc/nginx/conf.d/default.conf

if [ -z "${DOMINIO:-}" ]; then
    cp /etc/nginx/aulahub/http.conf "$DEST"
    echo "aulahub: modo HTTP"
    exit 0
fi

envsubst '${DOMINIO}' < /etc/nginx/aulahub/https.conf.template > "$DEST"
echo "aulahub: modo HTTPS para $DOMINIO"

TEMP=/etc/nginx/certs/temp
LIVE="/etc/letsencrypt/live/$DOMINIO"
mkdir -p "$TEMP"
if [ ! -s "$TEMP/fullchain.pem" ]; then
    openssl req -x509 -nodes -newkey rsa:2048 -days 30 -subj "/CN=$DOMINIO" \
        -keyout "$TEMP/privkey.pem" -out "$TEMP/fullchain.pem" 2>/dev/null
fi

apontar() {
    if [ -s "$LIVE/fullchain.pem" ] && [ -s "$LIVE/privkey.pem" ]; then alvo="$LIVE"; else alvo="$TEMP"; fi
    ln -sfn "$alvo" /etc/nginx/certs/atual
}
assinatura() {
    echo "$(readlink /etc/nginx/certs/atual):$(stat -L -c %Y /etc/nginx/certs/atual/fullchain.pem 2>/dev/null || echo 0)"
}

apontar
echo "aulahub: certificado em uso: $(readlink /etc/nginx/certs/atual)"

# Troca para o certificado do Let's Encrypt quando ele sair e recarrega a cada renovação.
(
    anterior=$(assinatura)
    while sleep 60; do
        apontar
        atual=$(assinatura)
        if [ "$atual" != "$anterior" ]; then
            echo "aulahub: certificado mudou ($(readlink /etc/nginx/certs/atual)), recarregando nginx"
            nginx -s reload || true
            anterior="$atual"
        fi
    done
) &
