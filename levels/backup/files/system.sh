#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh shop
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null

for service in ${*:-db shop}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # The database, named shop. Its data is in the volume shop-data, which stays when the container is replaced.
    # `docker exec -it db psql -U postgres shop` opens it, \d lists the tables, \q leaves
    db) docker run -d --name db --restart unless-stopped --network parcels -v shop-data:/var/lib/postgresql/data \
      -e POSTGRES_PASSWORD=not-a-secret -e POSTGRES_DB=shop postgres:17-alpine ;;

    # Takes orders, all day. `docker logs shop` shows them, and each one that fails
    shop) docker run -d --init --name shop --network parcels -e PGPASSWORD=not-a-secret \
      -v "$PWD/shop.sh:/shop.sh:ro" --entrypoint sh postgres:17-alpine /shop.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
