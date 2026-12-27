#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# There is not much yet: one container with the website, at port 8300.
cd "$(dirname "$0")" || exit 1

docker rm -f www >/dev/null 2>&1
docker run -d --init --name www -p 8300:3000 -v "$PWD/www:/app:ro" node:24-alpine node /app/server.mjs >/dev/null && echo "started www"
