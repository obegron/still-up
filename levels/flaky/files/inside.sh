#!/bin/sh
# Runs in the container of tests.sh: a shop with an empty database, and then the tests
mkdir -p /data
export NODE_OPTIONS="--import /work/around.mjs --disable-warning=ExperimentalWarning"
# The shop is in Norway
export TZ=Europe/Oslo
node shop/mailer.mjs > /data/mailer.log 2>&1 &
node shop/api.mjs > /data/api.log 2>&1 &
[ -z "$OTHERS" ] || node others.mjs &
sleep 2
# The build server is somewhere in the cloud, and has the time of the cloud
export TZ=UTC
unset SLOW STILL
node --test --test-concurrency=6 --test-reporter="${REPORTER:-spec}" test/"$1"*.test.mjs
code=$?
[ $code = 0 ] || { echo "--- the shop said:"; tail -n 5 /data/api.log /data/mailer.log; }
exit $code
