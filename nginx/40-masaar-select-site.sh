#!/bin/sh
# Pick the HTTPS site when certificates are mounted, otherwise serve HTTP.
set -eu

CERT_DIR=/etc/nginx/certs
SITE_DIR=/etc/nginx/masaar-sites

if [ -s "$CERT_DIR/fullchain.pem" ] && [ -s "$CERT_DIR/privkey.pem" ]; then
    cp "$SITE_DIR/tls.conf" /etc/nginx/conf.d/default.conf
    echo "masaar: TLS certificates found, serving HTTPS on 443 (80 redirects)"
else
    cp "$SITE_DIR/http.conf" /etc/nginx/conf.d/default.conf
    echo "masaar: no certificates in $CERT_DIR, serving HTTP only on 80"
fi
