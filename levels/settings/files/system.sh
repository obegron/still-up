#!/bin/sh
# Starts the whole system, in the machine:   sh system.sh
# The settings are not in this folder. They are in the machine: /etc/nordlys/settings.json
cd "$(dirname "$0")" || exit 1

# The website runs as the user "node", and not as root: strangers talk to it all day
docker rm -f www >/dev/null 2>&1
docker run -d --init --name www --restart unless-stopped --user node -p 8300:3000 \
  -v /etc/nordlys:/settings:ro \
  -v "$PWD/www:/app:ro" node:24-alpine node /app/server.mjs >/dev/null && echo "started www"
