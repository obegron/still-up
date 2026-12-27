#!/bin/sh
# Stands in for the customers, who visit the website all the time. Prints each visit that fails, and why.
# Like every browser, they want a certificate that is valid, for this name, and from an authority that they trust.
echo "$(date -u '+%F %T') the first customers come"
n=0; bad=0
while :; do
  why=$(curl -sS -m 20 -f -o /dev/null --cacert /ca/ca.crt --resolve www.nordlys.test:443:203.0.113.10 https://www.nordlys.test/ 2>&1) ||
    { bad=$((bad+1)); echo "$(date -u '+%F %T') failed: $why"; }
  n=$((n+1)); [ $((n % 50)) = 0 ] && echo "$(date -u '+%F %T') $n visits, $bad failed"
  sleep 0.3
done
