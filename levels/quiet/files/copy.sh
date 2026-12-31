#!/bin/sh
# Copies the archive of the harbour for the customs, who fetch it at six. Most nights only what is new, once a year all of it.
# The copy is written at the very end: either it is whole, or it is not there. Until then, the pages are in memory.
# The archive has room for one. Whoever writes into it puts their name into archive.lock, and the copy waits until it is gone
PAGES=52000 page=0 waits='' next=5000
cd /harbour || exit 1
say() { echo "$(date +%H:%M) $*"; }
rm -f copy.done; began=$(date +%s) last=$(date +%s)
say "all of the archive, $PAGES pages"
while [ $page -lt $PAGES ]; do
  sleep 1; now=$(date +%s)
  if [ -e archive.lock ]; then
    [ "$waits" ] || say "page $page: waiting for the $(cat archive.lock)"; waits=1
  else
    [ "$waits" ] && say "page $page: going on"; waits=''
    page=$((page + (now - last) * 2))
    if [ $page -ge $next ]; then say "page $page"; next=$((page / 5000 * 5000 + 5000)); fi
  fi
  last=$now; echo "$began $page" >copy.new; mv copy.new copy.state
done
echo "$began" >copy.done; say "the copy is whole, and written"
while :; do sleep 60; done
