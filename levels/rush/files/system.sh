#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh tickets
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null

for service in ${*:-organiser tickets edge}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # The computer of the organiser. Not ours
    organiser) docker run -d --init --name organiser --restart unless-stopped --network parcels \
      -v organiser-data:/data -v "$PWD/organiser:/app:ro" node:24-alpine node /app/server.mjs ;;

    # Our ticket shop. After a change in tickets/: sh system.sh tickets edge
    tickets) docker run -d --name tickets --network parcels \
      -v "$PWD/tickets:/app:ro" node:24-alpine node /app/server.mjs ;;

    # nginx, at http://localhost:8300. It looks up the address of tickets only when it starts
    edge) docker run -d --name edge --restart unless-stopped --network parcels -p 8300:80 \
      -v "$PWD/edge:/etc/nginx/conf.d:ro" nginx:alpine ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
