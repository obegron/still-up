#!/bin/sh
# Looks at one thing, and reports it to the board:   sensor.sh fog 5     every five minutes: at 02:00, 02:05, 02:10
name=$1 every=$(($2 * 60)) last=''
cd /harbour || exit 1; mkdir -p reports
while :; do
  now=$(date +%s)
  if [ "$((now / every))" != "$last" ] && [ -e "sea/$name" ]; then
    last=$((now / every)); value=$(cat "sea/$name")
    echo "$now $value" >"reports/$name.new" && mv "reports/$name.new" "reports/$name"; echo "$(date +%H:%M) $value"
  fi
  sleep 1
done
