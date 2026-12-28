"""The orders. POST /create {customer, article, amount}   GET /limit"""
from psycopg_pool import ConnectionPool

from web import call, serve

# The database gives us four connections, and no more
pool = ConnectionPool("host=db dbname=postgres user=orders password=shop", min_size=4, max_size=4, timeout=3600, open=True)


def answer(path, body):
    if path == "/create":
        with pool.connection() as db:   # all or nothing: if something fails, there is no order
            number = db.execute("insert into orders (customer, article, amount, state) values (%s, %s, %s, 'new') returning id",
                                (body["customer"], body["article"], body["amount"])).fetchone()[0]
            left = call("http://stock/reserve", {"article": body["article"], "amount": body["amount"]})["left"]
            state = call("http://payments/charge", {"order": number, "amount": body["amount"]})["state"]
            db.execute("update orders set state = %s where id = %s", (state, number))
        return {"order": number, "state": state, "left": left}
    if path == "/limit":
        with pool.connection() as db:
            return {"open": db.execute("select count(*) from orders where state = 'new'").fetchone()[0]}


serve(answer)
