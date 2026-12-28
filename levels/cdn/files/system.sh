#!/bin/sh
# Starts the website, in the machine:              sh system.sh
# Or replaces only one of its parts:               sh system.sh web2
# There are three copies of the website, web1 to web3. Each has a cache of its own, in the volumes cache1 to cache3
cd "$(dirname "$0")" || exit 1
docker network inspect bakery >/dev/null 2>&1 || docker network create --subnet 172.30.0.0/24 bakery >/dev/null

for part in ${*:-web1 web2 web3 balancer}; do
  docker rm -f $part >/dev/null 2>&1
  case $part in
    web[123]) n=${part#web}
      docker run -d --init --name $part --restart unless-stopped --network bakery --ip 172.30.0.1$n -v cache$n:/cache -v "$PWD/site:/site:ro" node:24-alpine node /site/site.mjs ;;
    balancer) docker run -d --name balancer --restart unless-stopped --network bakery -p 8500:80 -v "$PWD/balancer.conf:/etc/nginx/conf.d/default.conf:ro" nginx:alpine ;;
    *) echo "no such part: $part"; exit 1 ;;
  esac >/dev/null && echo "started $part"
done
