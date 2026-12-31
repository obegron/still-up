#!/bin/sh
# The harbour and the boats get the weather with a key, which is good for one day. One hour before its end, this fetches the next one.
# At that moment, the weather service forgets the old one.
#   docker exec keys sh /night/keys.sh now     fetches one at once
cd /harbour || exit 1
say() { echo "$(date +%H:%M) $*"; }
fetch() {   # the weather service knows our word. We play it here, with what it has told us
  word=$(sed -n 's/^word=//p' /night/keys.conf)
  if [ "$(printf %s "$word" | sha256sum | cut -c1-64)" != "$(cat weather.service)" ]; then say "refused: this is not the word" | tee -a keys.log; return 1; fi
  until=$(($(date +%s) / 86400 * 86400 + 86400 + 21600)); echo "$until $1" >key.new; mv key.new key; say "a new key, good until 06:00 of the next day" | tee -a keys.log
}
if [ "$1" = now ]; then fetch hand; exit; fi
while ! [ -e key ]; do sleep 1; done
read -r until by <key; say "the key is good until 06:00. I fetch the next one at 05:00"
while :; do
  read -r until by <key
  if [ "$(date +%s)" -ge $((until - 3600)) ]; then fetch itself || sleep 60; fi
  sleep 1
done
