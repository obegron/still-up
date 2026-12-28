#!/bin/sh
# Starts the website of the planetarium:   sh system.sh
cd "$(dirname "$0")" || exit 1
docker rm -f web >/dev/null 2>&1
docker run -d --init --name web --restart unless-stopped -p 8300:3000 -v "$PWD/web.mjs:/web.mjs:ro" node:24-alpine node /web.mjs >/dev/null && echo "started web"
