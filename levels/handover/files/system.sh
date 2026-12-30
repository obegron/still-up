#!/bin/sh
# Starts Midnight Pancakes. After a change in door.mjs, kitchen.mjs or here: sh system.sh
cd "$(dirname "$0")" || exit 1

docker network create pancakes >/dev/null 2>&1
start() { name=$1; shift; docker run -d --init --name "$name" --network pancakes --restart unless-stopped "$@" >/dev/null && echo "started $name"; }

# The orders are in the queue, and nowhere else. So it is only started when there is none
docker inspect queue >/dev/null 2>&1 || start queue redis:7-alpine

# A cook who is asked to go finishes the pancake first. That takes a moment
docker stop door kitchen-1 kitchen-2 >/dev/null 2>&1; docker rm door kitchen-1 kitchen-2 >/dev/null 2>&1
start door -v "$PWD:/pancakes:ro" -p 8040:8040 node:24-alpine node /pancakes/door.mjs
start kitchen-1 -v "$PWD:/pancakes:ro" -e COOK=kitchen-1 node:24-alpine node /pancakes/kitchen.mjs
start kitchen-2 -v "$PWD:/pancakes:ro" -e COOK=kitchen-2 node:24-alpine node /pancakes/kitchen.mjs
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:8040/ && exit 0; sleep 0.5; done
echo "the door does not answer. Look at: docker logs door"; exit 1
