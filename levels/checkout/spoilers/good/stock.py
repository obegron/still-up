# SPOILERS
"""The warehouse. POST /reserve {order, article, amount}   POST /release {order, article, amount}   GET /articles

It has a note for each order. So taking or giving back twice does nothing, and what was given back cannot be taken by a late request."""
import time

from psycopg_pool import ConnectionPool

from web import serve

pool = ConnectionPool("host=db dbname=postgres user=stock password=shop", min_size=4, max_size=4, timeout=4, open=True)
with pool.connection() as db:
    db.execute("create table if not exists reservations (id int primary key, state text not null)")


def answer(path, body):
    if path == "/reserve":
        time.sleep(0.3)   # the robot drives to the shelf
        with pool.connection() as db:
            if db.execute("insert into reservations values (%s, 'held') on conflict do nothing", (body["order"],)).rowcount:
                db.execute("update stock set amount = amount - %s where article = %s", (body["amount"], body["article"]))
            elif db.execute("select state from reservations where id = %s", (body["order"],)).fetchone()[0] != "held":
                return 409, {"error": "this order was cancelled"}
            return {"left": db.execute("select amount from stock where article = %s", (body["article"],)).fetchone()[0]}
    if path == "/release":
        with pool.connection() as db:
            if not db.execute("insert into reservations values (%s, 'released') on conflict do nothing", (body["order"],)).rowcount:
                if db.execute("update reservations set state = 'released' where id = %s and state = 'held'", (body["order"],)).rowcount:
                    db.execute("update stock set amount = amount + %s where article = %s", (body["amount"], body["article"]))
        return {"ok": True}
    if path == "/articles":
        with pool.connection() as db:
            return dict(db.execute("select article, amount from stock order by article").fetchall())


serve(answer)
