#!/bin/sh
# Starts the machine's night work:           sh system.sh
# It reads the file crontab only when it starts, so after a change there: sh system.sh
cd "$(dirname "$0")" || exit 1

docker rm -f night >/dev/null 2>&1
# crond starts jobs by the clock. Which, and when, is in the file crontab. `docker logs night` shows what it does
docker run -d --init --name night --restart unless-stopped -v "$PWD/jobs:/jobs" -v "$PWD/crontab:/etc/crontabs/root:ro" \
  --entrypoint crond nginx:alpine -f -l 5 -L /dev/stdout >/dev/null && echo "started night"
