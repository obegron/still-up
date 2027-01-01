#!/bin/sh
# What happens when the server starts:   sh system.sh
cd "$(dirname "$0")" || exit 1
docker network inspect club >/dev/null 2>&1 || docker network create club >/dev/null
docker rm -f web redis boards relay engine >/dev/null 2>&1

# The settings of the kernel
sysctl -p 99-fast.conf >/dev/null 2>&1

run() { name=$1; shift; docker run -d --name "$name" --restart unless-stopped -v "$PWD/club:/club:ro" "$@" >/dev/null 2>&1 && echo "started $name"; }
# The games. Saved to disk five seconds after a move
run redis --network club redis:8-alpine redis-server --save 5 1
# The website, at http://localhost:8300
run web --network club -p 8300:3000 python:3.13-alpine python3 -u /club/web.py
# Sends the moves of our 200 boards to the chess federation, one line for each board. Runs in the network of the server itself
run boards --network host python:3.13-alpine python3 -u /club/feed.py boards 200
# The same for the 150 boards of the youth tournament, in a network of its own
run relay --network club --sysctl net.ipv4.ip_local_port_range="40000 40099" python:3.13-alpine python3 -u /club/feed.py relay 150
# All games since 1923
for i in $(seq 300); do docker exec redis redis-cli ping 2>/dev/null | grep -q PONG && break; sleep 0.2; done
docker exec redis redis-cli setrange archive 450000000 . >/dev/null
# Wait until all have started
for i in $(seq 90); do
  wget -T 5 -qO /dev/null http://127.0.0.1:8300/ 2>/dev/null && [ -n "$(docker logs boards 2>&1)" ] && [ -n "$(docker logs relay 2>&1)" ] && exit 0
  sleep 1
done
echo "Not everything has started. docker logs can say why"
