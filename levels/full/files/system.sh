#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# The website, at port 8300. Its data is on a disk of its own, /srv/parcels. The container knows it as /data.
cd "$(dirname "$0")" || exit 1

docker rm -f www >/dev/null 2>&1
docker run -d --init --name www --restart unless-stopped -p 8300:3000 \
  -v "$PWD/www:/app:ro" -v /srv/parcels:/data node:24-alpine node /app/server.mjs >/dev/null && echo "started www"
