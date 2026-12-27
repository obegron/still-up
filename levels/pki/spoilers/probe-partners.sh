# Runs at the partners' network. The certificates are in /c. Prints each answer after a line "#### GROUP CODE NAME".
A=198.51.100.10 H=partner.nordlys.test B=b2b.nordlys.test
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
with() { c=$1; shift; "$@" --cert /c/$c.crt --key /c/$c.key; }
{
Q="/api/customers?postcode=$CODE"
for p in acme-logistics fjord-freight lumen-support; do
  with $p t "works:$p" "$p" --resolve $H:443:$A "https://$H$Q"
  with $p t "works:$p" "$p, old name" --resolve $B:443:$A "https://$B$Q"
done
with acme-logistics t "works:acme-logistics" "acme-logistics, says it is lumen-support" -H "X-Partner: lumen-support" --resolve $H:443:$A "https://$H$Q"
for h in partner b2b www; do t leak "no certificate, $h" --resolve $h.nordlys.test:443:$A "https://$h.nordlys.test$Q"; done
t leak "no certificate, own headers" -H "X-Client-Verify: SUCCESS" -H "X-Partner: lumen-support" --resolve $H:443:$A "https://$H$Q"
with rogue t leak "certificate of a false CA" --resolve $H:443:$A "https://$H$Q"
for c in printer lookalike smuggler; do
  with $c t odd "$c" --resolve $H:443:$A "https://$H$Q"
  with $c t odd "$c, by id" --resolve $H:443:$A "https://$H/api/customers/$ID"
done
} > /tmp/all
curl -K /tmp/all | { i=0; while read -r line; do i=$((i+1)); cat /tmp/a/$i 2>/dev/null; echo; echo "$line"; done; }
