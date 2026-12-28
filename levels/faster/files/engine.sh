#!/bin/sh
# Starts the new chess engine, which explains the games to the spectators:   sh engine.sh
cd "$(dirname "$0")" || exit 1
docker rm -f engine >/dev/null 2>&1
docker run -d --name engine --network club -v "$PWD/club:/club:ro" python:3.13-alpine python3 -u /club/engine.py >/dev/null; sleep 3; docker logs engine
