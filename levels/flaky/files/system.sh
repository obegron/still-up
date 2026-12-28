#!/bin/sh
# Starts the real shop, with its real orders, at http://localhost:8300 :   sh system.sh
cd "$(dirname "$0")" || exit 1
docker rm -f shop >/dev/null 2>&1
docker run -d --init --name shop --restart unless-stopped -p 8300:3000 -v shop-data:/data -v "$PWD/shop:/shop:ro" -e TZ=Europe/Oslo -e NODE_OPTIONS=--disable-warning=ExperimentalWarning \
  node:24-alpine sh -c 'node /shop/mailer.mjs & exec node /shop/api.mjs' >/dev/null && echo "started shop"
