#!/bin/sh
# Runs the tests once, with a shop of their own:   sh tests.sh
# Or only one of them:                             sh tests.sh mail
#
# And in other surroundings. The programs stay the same, only the world around them changes:
#   SLOW=300     the disk needs 300 milliseconds for each writing
#   CLOCK=08:15  it is 08:15 (UTC)
#   STILL=1      the clock of the shop stands still
#   OTHERS=1     other customers order all the time, with a coupon
# For example:   SLOW=100 CLOCK=12:00 sh tests.sh newest
cd "$(dirname "$0")" || exit 1
exec docker run --rm --init -v "$PWD:/work" -w /work -e SLOW -e CLOCK -e STILL -e OTHERS -e REPORTER node:24-alpine sh inside.sh "$1"
