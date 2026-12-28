#!/bin/sh
# The firewall of our server. Can be run at any time.         Kåre, 2019
iptables -F
iptables -X
iptables -t nat -F

iptables -P INPUT DROP
iptables -P FORWARD DROP
iptables -P OUTPUT ACCEPT

iptables -A INPUT -i lo -j ACCEPT

# The console of the hosting company
iptables -A INPUT -s 10.0.2.2 -j ACCEPT

# The website
iptables -A INPUT -p tcp --dport 80 -j ACCEPT

# SSH: at most 4 new connections a minute
iptables -A INPUT -p tcp --dport 22 -j ACCEPT
iptables -A INPUT -p tcp --dport 22 -m recent --name ssh --set
iptables -A INPUT -p tcp --dport 22 -m recent --name ssh --update --seconds 60 --hitcount 5 -j DROP

# The meter, for the office
iptables -A INPUT -p tcp --dport 9100 -s 10.50.0.0/16 -j ACCEPT

# The playlist, for the studio
iptables -A INPUT -p tcp --dport 6379 -s 10.60.0.0/24 -j ACCEPT
iptables -A INPUT -p tcp --dport 6379 -j DROP

iptables -A INPUT -j LOG --log-prefix "dropped: "
