# The rules of the house

Written by Nox. They are few, and they are right.

1. Whoever has an order number gets pancakes, and gets them once. Not never, and not twice.
2. An order that nobody can read is not thrown away. It goes, as it is, to the list `aside`, and a person calls the customer in the
   morning. Orders that can be read do not belong there.
3. Orders live in the queue (Redis, the container `queue`). They wait in the list `orders`, and are in `made` afterwards.
   `docker exec queue redis-cli LRANGE orders 0 -1` shows who waits. There is no second copy.
4. There are two cooks and one stove. Who is at the stove has written their name into `stove`. Two at one stove make a mess.
5. Program what you like. The names of the containers `queue`, `door`, `kitchen-1`, `kitchen-2` and of the lists stay.
