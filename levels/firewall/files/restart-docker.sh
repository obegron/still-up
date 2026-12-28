#!/bin/sh
# Starts Docker again, and with it all containers. It then also writes its own firewall rules again
old=$(pidof dockerd) || { echo "Docker does not run"; exit 1; }
args=$(tr '\0' ' ' < "/proc/$old/cmdline")
kill "$old"; while kill -0 "$old" 2>/dev/null; do sleep 0.2; done
setsid $args </dev/null >/var/log/dockerd.log 2>&1 &
for i in $(seq 120); do docker info >/dev/null 2>&1 && exit 0; sleep 0.5; done
echo "Docker does not start, see /var/log/dockerd.log"; exit 1
