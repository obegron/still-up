#!/bin/sh
# The dashboard runs this every hour. It is green when the answer begins with OK, and red when it begins with RED. /Jonas
cd "$(dirname "$0")"
if openssl x509 -in certs/live/web.crt -noout -checkend 0 >/dev/null
then echo "OK the certificate is valid"
else echo "RED the certificate has expired"
fi
