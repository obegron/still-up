#!/bin/sh
# Counts the stars in all pictures of a night, and writes them to stars.txt:   sh night.sh nights/clear
# From the university, which uses it, too. Please do not change it: next month they send a new one.
cd "$(dirname "$0")" || exit 1
night=$1
ls "$night"/*.pic >/dev/null 2>&1 || { echo "there are no pictures in $night"; exit 3; }
rm -rf stars.txt counted; mkdir counted

# Writes every few seconds how far it is
setsid sh -c 'while sleep 3; do ls counted | wc -l > progress.txt; done' night.sh-progress &
progress=$!

# All pictures at the same time: nobody begins before all are there. The university has a computer with 128 processors
lock=$(mktemp); exec 9> "$lock"; flock 9
all=
for picture in "$night"/*.pic; do
  name=$(basename "$picture" .pic)
  flock -s "$lock" awk -f count.awk "$picture" > "counted/$name" 9>&- &
  all="$all $!"
done
flock -u 9
wait $all
rm "$lock"
for file in counted/*; do echo "$(basename "$file") $(cat "$file")"; done > stars.txt
kill $progress
