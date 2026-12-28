"""The payments. POST /charge {order, amount}: an order that is charged already is not charged again."""
import threading

from web import call, serve

BOOK = "/data/charges"   # one line for each charge: the number of the order, and the amount
one_at_a_time = threading.Lock()


def answer(path, body):
    if path == "/charge":
        # The bank wants that we have no more than 1000 open orders
        if call("http://orders/limit")["open"] >= 1000:
            return {"state": "refused"}
        with one_at_a_time, open(BOOK, "a+") as book:
            book.seek(0)
            if str(body["order"]) not in [line.split()[0] for line in book]:
                book.write(f"{body['order']} {body['amount']}\n")
        return {"state": "paid"}


serve(answer)
