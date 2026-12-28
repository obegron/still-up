#!/bin/sh
# Customers look for their parcels. Prints each time that one gets no answer
n=2000
while :; do
  n=$((n + 1)); sleep 4
  curl -s -f -m 10 -o /dev/null "http://203.0.113.10/track?number=NP$n" || echo "$(date -u +%T) no answer for NP$n"
done
