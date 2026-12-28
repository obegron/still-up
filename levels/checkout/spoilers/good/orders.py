# SPOILERS
"""The orders. POST /create {customer, article, amount}   GET /limit

An order is new, then charging, and in the end paid or cancelled. Each step is in the database before we ask anybody,
so whatever stays silent or crashes, finish() knows what is left to do."""
import threading, time, traceback

from psycopg_pool import ConnectionPool

from web import call, serve

pool = ConnectionPool("host=db dbname=postgres user=orders password=shop", min_size=4, max_size=4, timeout=15, open=True)
places = threading.Semaphore(6)   # so many orders at a time. With more, all are slow, and none is ready in time


def query(sql, *values):   # has a connection only for this moment, and never while we wait for others
    with pool.connection() as db:
        rows = db.execute(sql, values)
        return rows.fetchall() if rows.description else rows.rowcount


def cancel(number):
    query("update orders set state = 'cancelled' where id = %s and state in ('new', 'charging')", number)


def charge(number, amount):
    state = call("http://payments/charge", {"order": number, "amount": amount})["state"]
    if state == "paid":
        query("update orders set state = 'paid' where id = %s", number)
    else:
        cancel(number)
    return state


def create(body):
    if not places.acquire(timeout=8):
        return 503, {"error": "too many customers. Nothing was ordered"}
    try:
        return order(body)
    finally:
        places.release()


def order(body):
    number = query("insert into orders (customer, article, amount, state) values (%s, %s, %s, 'new') returning id", body["customer"], body["article"], body["amount"])[0][0]
    try:
        left = call("http://stock/reserve", {"order": number, "article": body["article"], "amount": body["amount"]})["left"]
    except Exception:
        cancel(number)
        return 503, {"error": "the warehouse does not answer. Nothing was ordered"}
    if not query("update orders set state = 'charging' where id = %s and state = 'new'", number):
        return 503, {"error": "this took too long. Nothing was ordered"}
    try:
        state = charge(number, body["amount"])
    except Exception:
        state = "pending"   # nobody knows whether it was charged. finish() asks until it does
    return {"order": number, "state": state, "left": left}


def finish():
    query("alter table orders add column if not exists released bool not null default false")
    query("alter table orders add column if not exists since timestamptz not null default now()")
    while True:
        try:
            query("update orders set state = 'cancelled' where state = 'new' and since < now() - interval '30 seconds'")
            for number, article, amount in query("select id, article, amount from orders where state = 'cancelled' and not released order by id limit 50"):
                call("http://stock/release", {"order": number, "article": article, "amount": amount})
                query("update orders set released = true where id = %s", number)
            for number, amount in query("select id, amount from orders where state = 'charging' and since < now() - interval '6 seconds' order by id limit 50"):
                charge(number, amount)
        except Exception:
            traceback.print_exc()
        time.sleep(1)


def answer(path, body):
    if path == "/create":
        return create(body)
    if path == "/limit":
        return {"open": query("select count(*) from orders where state in ('new', 'charging')")[0][0]}


threading.Thread(target=finish, daemon=True).start()
serve(answer)
