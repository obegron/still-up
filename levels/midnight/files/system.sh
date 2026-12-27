#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh edge
cd "$(dirname "$0")" || exit 1
docker network inspect internet >/dev/null 2>&1 || docker network create internet --subnet 203.0.113.0/24 >/dev/null

for service in ${*:-edge customers}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # nginx with the website, at the public address
    edge) docker run -d --name edge --restart unless-stopped --network name=internet,ip=203.0.113.10 \
      -v "$PWD/edge:/etc/nginx/conf.d:ro" -v "$PWD/certs:/certs:ro" nginx:alpine ;;

    # Visits the website all the time. `docker logs customers` shows each visit that fails
    customers) docker run -d --name customers --network name=internet,ip=203.0.113.20 \
      -v "$PWD/customers.sh:/customers.sh:ro" -v "$PWD/ca/ca.crt:/ca/ca.crt:ro" --entrypoint sh nginx:alpine /customers.sh ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
