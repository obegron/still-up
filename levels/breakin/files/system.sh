#!/bin/sh
# Starts the flower shop, in the machine:    sh system.sh
# Or replaces only one container:            sh system.sh shop
# A replaced container begins again from its image: what was written in the old one is gone.
cd "$(dirname "$0")" || exit 1
docker network inspect flowers >/dev/null 2>&1 || docker network create flowers >/dev/null

for service in ${*:-db shop customers}; do
  [ $service = shop ] && { docker build -q -t flowers shop >/dev/null || exit 1; }
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # The database. Its data is in the volume flowers-data, which stays when the container is replaced.
    # `docker exec -it db psql -U postgres` opens it, \d lists the tables, \q leaves
    db) docker run -d --name db --restart unless-stopped --network flowers -v flowers-data:/var/lib/postgresql/data \
      -e POSTGRES_PASSWORD=shop postgres:17-alpine ;;

    # The shop, from the folder shop/: http://localhost:8300 on your computer
    shop) docker run -d --init --name shop --restart unless-stopped --network flowers -p 8300:80 flowers ;;

    # The customers, all day long. `docker logs customers` shows their orders. Leave them alone, they are always right
    customers) docker run -d --init --name customers --restart unless-stopped --network host \
      -v "$PWD/customers.sh:/customers.sh:ro" --entrypoint sh nginx:alpine /customers.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
