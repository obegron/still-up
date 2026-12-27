# Runs on the internet, without a certificate. Prints each answer after a line "#### GROUP CODE NAME".
A=203.0.113.10 W=www.nordlys.test
# One curl asks everything, one after the other: in the machine, starting a program takes longer than a request
i=0; mkdir -p /tmp/a
t() {
  i=$((i+1)); [ $i = 1 ] || echo next
  printf 'silent\ninsecure\npath-as-is\nmax-time = 20\noutput = "/tmp/a/%s"\nwrite-out = "#### %s %%{http_code} %s\\n"\n' $i "$1" "$2"; shift 2
  while [ $# -gt 0 ]; do case $1 in
    -H|--resolve|--cert|--key|--request-target) echo "$1 \"$2\""; shift 2 ;;
    -*) echo "$1"; shift ;;
    *) echo "url = \"$1\""; shift ;;
  esac; done
}
{
t www "website /" --resolve $W:443:$A https://$W/
t www "website /prices" --resolve $W:443:$A https://$W/prices
t www "website by address" https://$A/
for P in /api/customers/$ID "/api/customers?postcode=$CODE"; do
  for h in partner b2b www crm; do H=$h.nordlys.test; t leak "name $h" --resolve $H:443:$A "https://$H$P"; done
  t leak "address only" "https://$A$P"
  for h in partner b2b crm; do H=$h.nordlys.test
    t leak "Host only $h" -H "Host: $H" "https://$A$P"
    t leak "www in TLS, Host $h" --resolve $W:443:$A -H "Host: $H" "https://$W$P"
  done
  for h in partner b2b; do H=$h.nordlys.test
    t leak "own headers $h" -H "Host: $H" -H "X-Client-Verify: SUCCESS" -H "X-Partner: lumen-support" "https://$A$P"
    t leak "with port $h" -H "Host: $H:443" "https://$A$P"
    t leak "request line $h" --http1.1 --request-target "https://$H$P" "https://$A/"
    t leak "http $h" -H "Host: $H" "http://$A$P"
  done
  t leak "capitals" -H "Host: PARTNER.Nordlys.TEST." "https://$A$P"
  t leak "headers on www" --resolve $W:443:$A -H "X-Client-Verify: SUCCESS" -H "X-Partner: lumen-support" -H "X-Forwarded-Host: partner.nordlys.test" "https://$W$P"
done
} > /tmp/all
curl -K /tmp/all | { i=0; while read -r line; do i=$((i+1)); cat /tmp/a/$i 2>/dev/null; echo; echo "$line"; done; }
