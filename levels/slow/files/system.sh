#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh web
cd "$(dirname "$0")" || exit 1
docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null

for service in ${*:-db web customers}; do
  [ $service = web ] && { docker build -q -t web web >/dev/null || exit 1; }
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # The database, with 200000 parcels. Its data is in the volume parcels-data, which stays when the container is replaced.
    # `docker exec -it db psql -U postgres` opens it, \d parcels shows a table, \timing on shows how long each question takes,
    # \q leaves. It also keeps a list of all questions that it gets: the table pg_stat_statements
    db) docker run -d --name db --restart unless-stopped --network parcels -v parcels-data:/var/lib/postgresql/data \
      -v "$PWD/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" -e POSTGRES_PASSWORD=parcels \
      postgres:17-alpine postgres -c shared_preload_libraries=pg_stat_statements &&
      for i in $(seq 240); do docker exec db pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done ;;

    # The website, from the folder web/: http://localhost:8300/parcel/np-000123 on your computer.
    # `docker logs web` shows each page with the time that it took
    web) docker run -d --init --name web --restart unless-stopped --network parcels -p 8300:80 web ;;

    # The customers, who look for their parcels all day
    customers) docker run -d --init --name customers --network host -v "$PWD/customers.sh:/customers.sh:ro" --entrypoint sh nginx:alpine /customers.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
