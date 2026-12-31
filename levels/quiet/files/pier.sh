#!/bin/sh
# The gate of a pier. It is open as long as this runs
gate=/harbour/pier-$1
trap 'rm -f $gate; echo "$(date +%H:%M) the gate is closed"; exit 0' TERM INT
echo open >"$gate"; echo "$(date +%H:%M) the gate is open"
while :; do sleep 1; done
