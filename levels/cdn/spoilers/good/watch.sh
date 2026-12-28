#!/bin/sh
# SPOILERS. Compares what each copy delivers, with its headers, with approved/page.txt, and replaces a copy that differs
cd "$(dirname "$0")" || exit 1
look() { docker run --rm --network bakery nginx:alpine curl -si -m 8 --retry 4 --retry-delay 1 --retry-connrefused "http://$1/" | grep -vi "^date:"; }
[ "$1" = approve ] && { look web1 > approved/page.txt; exit; }
code=0
for copy in web1 web2 web3; do
  look $copy > /tmp/page
  cmp -s /tmp/page approved/page.txt && continue
  echo "changed: $copy"; code=1
  sh system.sh $copy >/dev/null 2>&1
done
[ $code = 0 ] && echo "all is well"
exit $code
