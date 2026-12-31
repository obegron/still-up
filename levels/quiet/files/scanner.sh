#!/bin/sh
# Reads the papers of the boats into the archive, sheet by sheet. Somebody switches it on when there are papers
cd /harbour || exit 1
say() { echo "$(date +%H:%M) $*"; }
trap 'rm -f archive.lock; say "switched off"; exit 0' TERM INT
sheet=0; say "switched on"
while :; do
  sheet=$((sheet + 1)); echo scanner >archive.lock
  for i in 1 2 3 4 5 6; do sleep 1; done
  if [ -e archive.lock ]; then say "sheet $sheet is in the archive"
  else say "sheet $sheet: my name is gone from archive.lock! Somebody has read while I was writing"; echo "$sheet" >>torn; fi
  rm -f archive.lock
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do sleep 1; done
done
