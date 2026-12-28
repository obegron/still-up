"""The door of the shop. POST /checkout {customer, article, amount}   GET /articles"""
from web import call, serve


def answer(path, body):
    if path == "/checkout":
        return call("http://orders/create", body)
    if path == "/articles":
        return call("http://stock/articles")


serve(answer)
