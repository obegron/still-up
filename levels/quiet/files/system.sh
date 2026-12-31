#!/bin/sh
# Starts what is not there yet. What is there stays as it is, whether it runs or not:   sh system.sh
# Takes away one thing, and starts it from its beginning:                              sh system.sh board
cd "$(dirname "$0")" || exit 1

docker network create harbour >/dev/null 2>&1; docker volume create harbour >/dev/null
[ $# = 0 ] || docker rm -f "$@" >/dev/null 2>&1
start() {
  name=$1 again=$2; shift 2; docker inspect "$name" >/dev/null 2>&1 && return
  docker run -d --init --name "$name" --network harbour --restart "$again" -v harbour:/harbour -v "$PWD:/night:ro" "$@" >/dev/null && echo "started $name"
}
node="node:24-alpine"
start board  unless-stopped -p 8060:8060 $node node /night/board.mjs
start pump   unless-stopped -p 8061:8061 $node node /night/pump.mjs
start copy   unless-stopped $node sh /night/copy.sh
start keys   unless-stopped $node sh /night/keys.sh
start pier-3 unless-stopped $node sh /night/pier.sh 3
# Works once and ends. Docker starts it again, so that the table is always a new one
start tide   always $node sh /night/tide.sh
# What looks out over the water. The number says after how many minutes it reports
start fog    unless-stopped $node sh /night/sensor.sh fog 5
start light  unless-stopped $node sh /night/sensor.sh light 5
start radio  unless-stopped $node sh /night/sensor.sh radio 5
start water  unless-stopped $node sh /night/sensor.sh water 360
# The scanner is only switched on when there are papers:  sh system.sh scanner
case " $* " in *" scanner "*) start scanner no $node sh /night/scanner.sh ;; esac
exit 0
