#!/bin/sh
# Makes the certificates of level pki again: sh tools/make-certs.sh   (needs openssl 3.4 or newer)
# They are test keys for a made-up company, published on purpose. Never use them for anything else.
set -e
cd "$(dirname "$0")/../levels/pki"
P=files/certs; S=spoilers/certs; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p $P $S; rm -f $P/*.crt $P/*.key $S/*.crt $S/*.key
DATES="-not_before 20261201000000Z -not_after 21261201000000Z"
key() { openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$1" 2>/dev/null; }
ca() { key "$T/$1.key"; openssl req -x509 -new -key "$T/$1.key" -subj "/CN=Nordlys Partner CA" $DATES -out "$T/$1.crt"; }
signed() { # signed CA FILE SUBJECT
  key "$2.key"; openssl req -new -key "$2.key" -subj "$3" -out "$T/csr"
  openssl x509 -req -in "$T/csr" -CA "$T/$1.crt" -CAkey "$T/$1.key" $DATES -out "$2.crt" 2>/dev/null
}
ca real; ca rogue; cp "$T/real.crt" $P/partner-ca.crt
key $P/edge.key
openssl req -x509 -new -key $P/edge.key -subj "/CN=www.nordlys.test" $DATES -out $P/edge.crt \
  -addext "subjectAltName=DNS:www.nordlys.test,DNS:partner.nordlys.test,DNS:b2b.nordlys.test"
for p in acme-logistics fjord-freight lumen-support; do signed real $P/$p "/O=$p/CN=$p"; done
signed rogue $S/rogue "/O=lumen-support/CN=lumen-support"
signed real $S/printer "/O=nordlys-office/CN=Printer 3"
signed real $S/lookalike "/O=acme-logistics2/CN=acme-logistics2"
signed real $S/smuggler "/O=CN=lumen-support/CN=Printer 4"
chmod 644 $P/* $S/*
