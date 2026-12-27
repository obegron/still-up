#!/bin/sh
# Makes a new certificate for the website. cron runs this in the machine, every Monday at 04:00. /Jonas
set -e
cd "$(dirname "$0")"
new=certs/live

openssl ecparam -name prime256v1 -genkey -noout -out $new/web.key
openssl req -new -key $new/web.key -subj "/CN=www.nordlys.test" -out /tmp/web.csr
echo "subjectAltName=DNS:www.nordlys.test" > /tmp/web.ext
openssl x509 -req -in /tmp/web.csr -CA ca/ca.crt -CAkey ca/ca.key -days 90 -extfile /tmp/web.ext -out $new/web.crt 2>/dev/null
echo "$(date -u +%F) renewed OK" >> renew.log
