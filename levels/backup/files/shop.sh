#!/bin/sh
# Stands in for our program and its customers: an order every few seconds, with its payment.
# Prints the number of each order, or why it could not be saved.
while :; do
  number=$(date -u +%y%m%d%H%M%S)
  answer=$(psql -h db -U shop -d shop -v ON_ERROR_STOP=1 -Atq 2>&1 <<END
begin;
insert into orders (number, customer, kilos, made) select $number, id, 1 + $number % 9, now() from customers order by random() limit 1 returning 'saved';
insert into payments (number, kroner) values ($number, 61);
commit;
END
)
  if [ "$answer" = saved ]; then echo "order $number"; else echo "$(date -u +%T) failed: $answer"; fi
  sleep 4
done
