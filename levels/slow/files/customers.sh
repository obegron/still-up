#!/bin/sh
# Customers look for their parcels, and some of them write the number in small letters
n=0
while :; do
  n=$((n + 7919)); sleep 3
  curl -s -m 60 -o /dev/null "http://127.0.0.1:8300/parcel/$(printf 'np-%06d' $((n % 200000 + 1)))"
done
