#!/bin/sh
# Starts the museum. After a change in museum.mjs: sh system.sh      The database runs on, with all that is in it
cd "$(dirname "$0")" || exit 1

docker network create museum >/dev/null 2>&1
docker start db >/dev/null 2>&1 || docker run -d --name db --network museum --restart unless-stopped \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=museum -v museum-db:/var/lib/postgresql/data postgres:17-alpine >/dev/null || exit 1
for i in $(seq 90); do docker exec db psql -qU postgres -h 127.0.0.1 museum -c "select 1" >/dev/null 2>&1 && break; sleep 1; done
docker exec -i db psql -qU postgres museum < schema.sql 2>&1 | grep -v NOTICE

docker rm -f museum >/dev/null 2>&1
docker run -d --init --name museum --network museum --restart unless-stopped -p 8086:8086 -v "$PWD:/museum:ro" node:24-alpine node /museum/museum.mjs >/dev/null || exit 1
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:8086/ && echo "the museum is open" && exit 0; sleep 0.5; done
echo "the museum does not answer. Look at: docker logs museum"; exit 1
