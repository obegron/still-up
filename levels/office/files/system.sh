#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# One container with two programs: the website, and the page for the office.
cd "$(dirname "$0")" || exit 1

docker rm -f www >/dev/null 2>&1
docker run -d --init --name www --restart unless-stopped \
  -p 127.0.0.1:80:3000 \
  -p 4000:4000 \
  -v "$PWD/www:/app:ro" node:24-alpine node /app/server.mjs >/dev/null && echo "started www"

# A computer somewhere on the internet, with curl. For it, our machine has the address 203.0.113.1:
#   docker exec outside curl -s -m 5 http://203.0.113.1/
docker network inspect internet >/dev/null 2>&1 || docker network create internet --subnet 203.0.113.0/24 --gateway 203.0.113.1 >/dev/null
docker rm -f outside >/dev/null 2>&1
docker run -d --init --name outside --network internet --entrypoint sleep nginx:alpine 1000000 >/dev/null && echo "started outside"
