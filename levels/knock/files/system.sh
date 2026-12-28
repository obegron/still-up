#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh edge
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null
docker network inspect internet >/dev/null 2>&1 || docker network create internet --subnet 203.0.113.0/24 >/dev/null

for service in ${*:-office edge customers}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # Our own program: the website, the login, and the pages for the office. It reads users.json and sessions.json
    # for each request, so a change there works at once. After a change in server.mjs: docker restart office
    office) docker run -d --init --name office --restart unless-stopped --network parcels \
      -v "$PWD/office:/office" -v "$PWD/log:/log" node:24-alpine node /office/server.mjs ;;

    # nginx in front of it, at the public address. After a change in edge/default.conf: docker restart edge
    edge) docker run -d --name edge --restart unless-stopped --network parcels --network name=internet,ip=203.0.113.10 -p 8300:80 \
      -v "$PWD/edge:/etc/nginx/conf.d:ro" -v "$PWD/log:/log" nginx:alpine ;;

    # Customers, who look for their parcels
    customers) docker run -d --init --name customers --network name=internet,ip=203.0.113.20 \
      -v "$PWD/customers.sh:/customers.sh:ro" --entrypoint sh nginx:alpine /customers.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
