#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh prices
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null

for service in ${*:-prices web tablet}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # Knows what a parcel costs
    prices) docker run -d --init --name prices --restart unless-stopped \
      -v "$PWD/prices:/app:ro" node:24-alpine node /app/server.mjs ;;

    # The website, at port 8300. It asks another program for the price
    web) docker run -d --init --name web --restart unless-stopped --network parcels -p 8300:3000 \
      -e PRICES=http://bob:3000 \
      -v "$PWD/web:/app:ro" node:24-alpine node /app/server.mjs ;;

    # Does the same as the tablets in the vans. We bought those, with their program, and cannot change it
    tablet) docker run -d --init --name tablet --restart unless-stopped --network parcels --entrypoint sh nginx:alpine -c \
      'while sleep 5; do echo "$(date +%T) 5 kilos: $(curl -sS -m 3 "http://bob:3000/?kilos=5" 2>&1)"; done' ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
