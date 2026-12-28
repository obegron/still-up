#!/bin/sh
# Starts the shop, in the machine:                                 sh system.sh
# Or builds only some programs again, and replaces them:           sh system.sh orders payments
cd "$(dirname "$0")" || exit 1
docker network inspect shop >/dev/null 2>&1 || docker network create shop >/dev/null
docker build -q -t shop shop >/dev/null || exit 1

for service in ${*:-db stock payments orders gateway}; do
  docker rm -f $service >/dev/null 2>&1
  health="--health-interval 10s --health-cmd"
  case $service in
    # The data is in the volume shop-data, which stays. `docker exec -it db psql -U postgres` opens the database, \q leaves
    db) docker run -d --name db --restart unless-stopped --network shop -v shop-data:/var/lib/postgresql/data \
      -v "$PWD/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" -e POSTGRES_PASSWORD=shop $health "pg_isready -q -U postgres" postgres:17-alpine &&
      for i in $(seq 240); do docker exec db pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done ;;
    # The payments keep their book in the volume shop-charges
    payments) docker run -d --init --name payments --restart unless-stopped --network shop -v shop-charges:/data $health "wget -qO- http://127.0.0.1/health" shop python3 -u /payments.py ;;
    gateway) docker run -d --init --name gateway --restart unless-stopped --network shop -p 8400:80 $health "wget -qO- http://127.0.0.1/health" shop python3 -u /gateway.py ;;
    stock | orders) docker run -d --init --name $service --restart unless-stopped --network shop $health "wget -qO- http://127.0.0.1/health" shop python3 -u /$service.py ;;
    *) echo "no such program: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
