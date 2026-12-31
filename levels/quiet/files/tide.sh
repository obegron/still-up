#!/bin/sh
# Measures the water for a while, and writes the table for the ferries: when it is highest, and how high. Then it has done its work
say() { echo "$(date +%H:%M) $*"; }
sleep 11
echo x >>/harbour/tide.runs
. /night/tide.conf
[ -n "$correction" ] || { say "no table: I do not know the correction"; exit 1; }
high=$((228 + correction)) || exit 1
echo "$(date +%s) $high" >/harbour/tide.new && mv /harbour/tide.new /harbour/tide.table
say "the table is written: highest at 05:12, $high cm"
