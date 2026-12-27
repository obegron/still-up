#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# Or replaces only one container:            sh system.sh app
cd "$(dirname "$0")" || exit 1

VERSION=1.1     # of the app. The images are there: docker images

docker network inspect parcels >/dev/null 2>&1 || docker network create parcels >/dev/null
for service in ${*:-app edge}; do
  docker rm -f $service >/dev/null 2>&1
  case $service in
    # Our own program
    app) docker run -d --init --name app --restart unless-stopped --network parcels parcels:$VERSION ;;

    # nginx, in front of it, at port 8300
    edge) docker run -d --name edge --restart unless-stopped --network parcels -p 8300:80 \
      -v "$PWD/edge:/etc/nginx/conf.d:ro" nginx:alpine ;;

    *) echo "no such service: $service"; exit 1 ;;
  esac >/dev/null && echo "started $service"
done
