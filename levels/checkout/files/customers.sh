#!/bin/sh
# Customers who order all at the same moment. For example 10, who wait for 30 seconds:   sh customers.sh 10 30
cd "$(dirname "$0")" || exit 1
exec docker run --rm -i --network host shop python3 - "$@" < customers.py
