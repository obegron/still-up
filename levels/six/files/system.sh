#!/bin/sh
# Starts the office of this machine: machine 1 is the south, machine 2 is the north. Both have this same folder.
# After a change, run it on both:  sh system.sh
cd "$(dirname "$0")" || exit 1
case "$(hostname)" in *-1) office=south;; *) office=north;; esac

sh network.sh $office || exit 1
docker stop office >/dev/null 2>&1; docker rm office >/dev/null 2>&1
docker run -d --init --name office --network host --restart unless-stopped -e OFFICE=$office -v "$PWD:/post:ro" node:24-alpine node /post/office.mjs >/dev/null || exit 1
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:8050/status && echo "the office in the $office is open" && exit 0; sleep 0.5; done
echo "the office does not answer. Look at: docker logs office"; exit 1
