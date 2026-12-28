#!/bin/sh
# Runs firewall.sh for somebody who does not want to lock themselves out:   sh careful.sh
# If nobody presses Enter within 30 seconds, all rules are taken away again.
cd "$(dirname "$0")" || exit 1
stay=/run/careful-$$   # this file says that the new rules may stay
rm -f $stay
setsid sh -c "sleep 30; [ -e $stay ] || { nft flush ruleset; sh restart-docker.sh; }" </dev/null >/dev/null 2>&1 &
sh firewall.sh
printf 'The new rules are there. If you can still read this and type, press Enter within 30 seconds: '
read -r _ && touch $stay && echo "Good. They stay."
