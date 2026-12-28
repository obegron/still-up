#!/bin/sh
# Starts the registry and the timetable with version 1, on machine 1. Was needed only once
cd "$(dirname "$0")" || exit 1
docker tag registry:2 127.0.0.1:5000/registry:latest && docker build -q -t 127.0.0.1:5000/line:latest line >/dev/null || exit 1
docker stack deploy --detach=true --resolve-image never -c registry.yml registry || exit 1
n=0; until wget -T 3 -qO /dev/null http://127.0.0.1:5000/v2/; do n=$((n + 1)); [ $n -lt 100 ] || exit 1; sleep 1; done
docker push -q 127.0.0.1:5000/registry:latest && docker push -q 127.0.0.1:5000/line:latest || exit 1
echo 1 > app/version; docker build -q -t 127.0.0.1:5000/site:latest app && docker push -q 127.0.0.1:5000/site:latest || exit 1
docker stack deploy --detach=true -c stack.yml shop >/dev/null
