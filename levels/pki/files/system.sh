#!/bin/sh
# Starts the whole system, in the VM:   sh /mnt/host/system.sh
# Or replaces only some containers:     sh /mnt/host/system.sh edge www
cd "$(dirname "$0")" || exit 1
here=$PWD

network() { docker network inspect "$1" >/dev/null 2>&1 || docker network create "$@" >/dev/null; }
network internet --subnet 203.0.113.0/24
network partners --subnet 198.51.100.0/24
network inside

run() { name=$1; shift; docker rm -f "$name" >/dev/null 2>&1; docker run -d --name "$name" "$@" >/dev/null && echo "started $name"; }

for service in ${*:-www partner-api edge partners outside}; do
  case $service in
    # The website of Nordlys Parcels
    www) run www --network inside -v "$here/api:/app:ro" node:24-alpine node /app/www.mjs ;;

    # Customer data for the partners
    partner-api) run partner-api --network inside -v "$here/api:/app:ro" \
      -v "$here/customers.json:/data/customers.json:ro" node:24-alpine node /app/partner-api.mjs ;;

    # nginx, in front of both. It has a public address and one for the partners
    edge) run edge --network name=internet,ip=203.0.113.10 --network name=partners,ip=198.51.100.10 --network inside \
      -v "$here/edge/conf.d:/etc/nginx/conf.d:ro" -v "$here/certs:/certs:ro" nginx:alpine ;;

    # Stands in for the partners, who call all day and all night. `docker logs partners` shows each call that fails
    partners) run partners --network name=partners,ip=198.51.100.20 \
      -v "$here/partners.sh:/partners.sh:ro" -v "$here/certs:/certs:ro" --entrypoint sh nginx:alpine /partners.sh ;;

    # Any computer on the internet, with curl, and without a certificate: `docker exec -it outside sh`
    outside) run outside --network name=internet,ip=203.0.113.99 --add-host www.nordlys.test:203.0.113.10 \
      --entrypoint sh nginx:alpine -c 'trap exit TERM; while :; do sleep 3600 & wait $!; done' ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac
done
