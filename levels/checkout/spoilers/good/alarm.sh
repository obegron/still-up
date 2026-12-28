#!/bin/sh
# SPOILERS. Asks each program for something that needs what an order needs, and orders nothing.
# They are in the order in which they need each other, so the first one that is silent is the cause
bad() { echo "cause: $1"; exit 1; }
ask() { timeout 12 docker exec gateway timeout 10 wget -T 8 -qO /dev/null "$1" 2>/dev/null; }
timeout 12 docker exec db psql -U postgres -qtAc "select 1" >/dev/null 2>&1 || bad db
ask http://stock/articles || bad stock
ask http://payments/health || bad payments
ask http://orders/limit || bad orders
ask http://127.0.0.1/health || bad gateway
echo "all is well"
