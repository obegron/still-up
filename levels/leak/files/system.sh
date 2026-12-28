#!/bin/sh
# Starts the test shop, in the machine:      sh system.sh
# Or replaces only one container:            sh system.sh api
cd "$(dirname "$0")" || exit 1
docker network inspect lamps >/dev/null 2>&1 || docker network create lamps >/dev/null

for service in ${*:-db api visitors}; do
  case $service in
    api) docker build -q -t lamps shop >/dev/null || exit 1 ;;
    visitors) docker build -q -t lamps-visitors visitors >/dev/null || exit 1 ;;
  esac
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # The database. Its data is in the volume lamps-data, which stays when the container is replaced.
    # init.sql runs only once, when that volume is new. `docker exec -it db psql -U postgres` opens the database, \q leaves
    db) docker run -d --name db --restart unless-stopped --network lamps -v lamps-data:/var/lib/postgresql/data \
      -v "$PWD/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" -e POSTGRES_PASSWORD=shop postgres:17-alpine postgres -c max_connections=30 &&
      for i in $(seq 240); do docker exec db pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done ;;

    # The search, from the folder shop/: http://localhost:8300/search?q=lamp on your computer. The limits are those of the real shop
    api) docker run -d --name api --network lamps -p 8300:80 -e DB="host=db user=postgres password=shop" \
      --memory 100m --memory-swap 100m --tmpfs /var/log/shop:size=12m \
      --health-cmd "wget -qO- http://127.0.0.1/health" --health-interval 10s lamps ;;

    # The visitors, from the folder visitors/. `docker logs -f visitors` shows which answers they get
    visitors) docker run -d --init --name visitors --restart unless-stopped --network host lamps-visitors ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
