#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh labels
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null

for service in ${*:-labels scanners}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # Makes labels. It may use 100 MB of memory, 60 of them for its data: the machine has other work to do
    labels) docker run -d --init --name labels --restart unless-stopped --network parcels -p 8300:3000 --memory 100m --memory-swap 100m \
      -v "$PWD/labels:/app:ro" node:24-alpine node --max-old-space-size=60 /app/server.mjs ;;

    # Stands in for the scanners in the vans. `docker logs scanners` shows each time that one gets no label
    scanners) docker run -d --init --name scanners --network parcels -v "$PWD/scanners.sh:/scanners.sh:ro" --entrypoint sh nginx:alpine /scanners.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
