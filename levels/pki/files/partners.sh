#!/bin/sh
# Stands in for the partners, who call all day. Prints each call that fails.
until curl -s -m 20 -f -o /dev/null --cacert /certs/edge.crt --cert /certs/lumen-support.crt --key /certs/lumen-support.key --resolve partner.nordlys.test:443:198.51.100.10 'https://partner.nordlys.test/api/customers?postcode=0150'; do sleep 1; done
echo "$(date -u +%T) the partners start to call"
n=0; bad=0
while :; do
  for p in acme-logistics fjord-freight lumen-support; do
    code=$(curl -s -m 20 -o /dev/null -w '%{http_code}' --cacert /certs/edge.crt --cert /certs/$p.crt --key /certs/$p.key --resolve partner.nordlys.test:443:198.51.100.10 "https://partner.nordlys.test/api/customers?postcode=0150")
    n=$((n+1)); [ "$code" = 200 ] || { bad=$((bad+1)); echo "$(date -u +%T) $p got $code"; }
  done
  [ $((n % 60)) = 0 ] && echo "$(date -u +%T) $n calls, $bad failed"
  sleep 0.3
done
