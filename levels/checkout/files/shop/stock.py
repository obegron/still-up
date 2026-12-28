"""The warehouse. POST /reserve {article, amount}   GET /articles"""
import time

from psycopg_pool import ConnectionPool

from web import serve

pool = ConnectionPool("host=db dbname=postgres user=stock password=shop", min_size=4, max_size=4, timeout=3600, open=True)


def answer(path, body):
    if path == "/reserve":
        time.sleep(0.3)   # the robot drives to the shelf
        with pool.connection() as db:
            return {"left": db.execute("update stock set amount = amount - %s where article = %s returning amount", (body["amount"], body["article"])).fetchone()[0]}
    if path == "/articles":
        with pool.connection() as db:
            return dict(db.execute("select article, amount from stock order by article").fetchall())


serve(answer)
