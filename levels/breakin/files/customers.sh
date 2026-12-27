# One order every two seconds. While /tmp/closed is there, a check is looking at the shop, and nobody orders
random() { awk -v max="$1" -v seed="$(od -An -N4 -tu4 /dev/urandom)" 'BEGIN { srand(seed); print 1 + int(rand() * max) }'; }
while true; do
  sleep 2; [ -e /tmp/closed ] && continue
  customer=$(random 1840) flower=$(random 4) digits=$(printf %04d "$(random 9999)")
  answer=$(curl -s -m 10 -d "{\"customer\": $customer, \"flower\": $flower, \"card\": \"411111111111$digits\"}" http://127.0.0.1:8300/order)
  if [ "$answer" = "thank you" ]; then echo "order $customer $flower $digits"; else echo "$(date -u +%T) an order failed: $(echo "$answer" | head -c 80)"; fi
done
