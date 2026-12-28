#!/bin/sh
# Plays the rush, in small:   sh rehearsal.sh [LOOKERS [BUYERS [TICKETS]]]
# All come within a few seconds. One buyer in four presses twice at once, and whoever gets an error tries again.
cd "$(dirname "$0")" || exit 1
docker run --rm -i --network parcels -v "$PWD/crowd.mjs:/crowd.mjs:ro" node:24-alpine node /crowd.mjs "{\"lookers\": ${1:-100}, \"buyers\": ${2:-60}, \"tickets\": ${3:-50}}"
