#!/bin/sh
# The network of the Night Post. system.sh calls it at each start

# Both kinds have a wall of their own, and here they are the same. Port 7000 is for parcels. 7001 to 7099 are ours, and nobody else's business
for wall in iptables ip6tables; do
  $wall -N WALL 2>/dev/null; $wall -F WALL
  $wall -A WALL -i lo -j RETURN
  $wall -A WALL -p tcp --dport 7001:7099 -j DROP
  $wall -C INPUT -j WALL 2>/dev/null || $wall -I INPUT -j WALL
done
exit 0
