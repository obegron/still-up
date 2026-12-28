#!/bin/sh
# What happens when the server starts, in this order:   sh system.sh
cd "$(dirname "$0")" || exit 1

# The programs that run on the server itself
pkill -f 'services.py 80 '; setsid python3 services.py 80 22 9100 3000 </dev/null >/dev/null 2>&1 &
# The firewall, and then Docker
sh firewall.sh
sh restart-docker.sh || exit 1
# The playlist, in a container
docker rm -f playlist >/dev/null 2>&1
docker run -d --name playlist --restart unless-stopped -p 6379:6379 redis:8-alpine >/dev/null && echo "started playlist"
