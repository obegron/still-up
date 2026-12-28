#!/bin/sh
# Starts both scales, in the machine:        sh system.sh
# Or replaces only one:                      sh system.sh oslo
# The program comes from the company Vekt, which made the scales. They send us images, and we have no source code.
cd "$(dirname "$0")" || exit 1

for town in ${*:-oslo bergen}; do
  case $town in
    oslo) port=8301 ;;
    bergen) port=8302 ;;
    *) echo "no such scale: $town"; exit 1 ;;
  esac
  docker rm -f $town >/dev/null 2>&1
  # latest, so that we always have the best one
  docker run -d --init --name $town --restart unless-stopped -p $port:3000 vekt/scale:latest >/dev/null && echo "started $town"
done
