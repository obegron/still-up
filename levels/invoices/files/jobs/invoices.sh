#!/bin/sh
# Writes the invoices of one day, one line for each customer: by hand  sh invoices.sh 2026-05-31
# Without a day, it is yesterday. A second time for the same day changes nothing.
day=${1:-$(date -d "@$(($(date +%s) - 86400))" +%F)}

[ -f "orders/$day.csv" ] || { echo "no orders of $day"; exit 1; }
# customer;parcels;kroner   becomes   customer;kroner
awk -F ';' '{ sum[$1] += $3 } END { for (name in sum) print name ";" sum[name] }' "orders/$day.csv" | sort > "invoices/$day.csv"
echo "$day: $(wc -l < "invoices/$day.csv") invoices"
