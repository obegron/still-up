#!/bin/sh
# Starts the bureau. After a change in office.mjs, jit.mjs or here: sh system.sh
cd "$(dirname "$0")" || exit 1

docker network create bureau >/dev/null 2>&1
docker rm -f office jit translator redis >/dev/null 2>&1
start() { name=$1; shift; docker run -d --init --name "$name" --network bureau --restart unless-stopped "$@" >/dev/null && echo "started $name"; }

# The head of Mr. Jit. He has only this one, and 2 MB fit into it. When it is full, he forgets what nobody has asked for in a long time
start redis redis:7-alpine redis-server --save "" --maxmemory 2mb --maxmemory-policy allkeys-lru
start translator -v "$PWD:/bureau:ro" node:24-alpine node /bureau/translator.mjs
start jit -v "$PWD:/bureau:ro" node:24-alpine node /bureau/jit.mjs
start office -v "$PWD:/bureau:ro" -v bureau-texts:/data -p 8020:8020 node:24-alpine node /bureau/office.mjs
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:8020/ && echo "the office is open" && exit 0; sleep 0.5; done
echo "the office does not answer. Look at: docker logs office"; exit 1
