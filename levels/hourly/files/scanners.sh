#!/bin/sh
# Stands in for the scanners in the vans. They ask for the labels of the parcels of today, again and again.
# Prints each time that one gets no label.
n=0
while :; do
  n=$((n+1)); number=$((5000 + n % 60))
  curl -s -f -m 10 -o /dev/null "http://labels:3000/label/$number?time=$(date +%s)$n" || echo "$(date -u +%T) no label for $number"
  sleep 0.5
done
