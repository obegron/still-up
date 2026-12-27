#!/bin/sh
# Makes the certificates of level midnight again: sh tools/make-certs-midnight.sh   (needs openssl 3.4 or newer)
# They are test keys for a made-up company, published on purpose. Never use them for anything else.
set -e
cd "$(dirname "$0")/../levels/midnight/files"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
key() { openssl ecparam -name prime256v1 -genkey -noout -out "$1"; }
site() { # site FOLDER FROM TO
  key "$1/web.key"; openssl req -new -key "$1/web.key" -subj "/CN=www.nordlys.test" -out "$T/csr"
  printf 'subjectAltName=DNS:www.nordlys.test\n' > "$T/ext"
  openssl x509 -req -in "$T/csr" -CA ca/ca.crt -CAkey ca/ca.key -not_before $2 -not_after $3 -extfile "$T/ext" -out "$1/web.crt" 2>/dev/null
}
key ca/ca.key; openssl req -x509 -new -key ca/ca.key -subj "/CN=Nordlys CA" -not_before 20260101000000Z -not_after 21260101000000Z -out ca/ca.crt
site certs 20260331000000Z 20260629000000Z
site certs/live 20260622040000Z 20260920040000Z
chmod 644 ca/* certs/web.* certs/live/*
