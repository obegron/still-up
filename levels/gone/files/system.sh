#!/bin/sh
# Starts the website, in the machine:   sh system.sh
cd "$(dirname "$0")" || exit 1

# Keep the one before, in case that the new one does not work
docker rm -f www-before >/dev/null 2>&1
docker stop www >/dev/null 2>&1 && docker rename www www-before

docker run -d --init --name www -p 8300:3000 -e GREETING="Happy Easter!" \
  -v "$PWD/www:/app:ro" node:24-alpine node /app/server.mjs >/dev/null && echo "started www"
