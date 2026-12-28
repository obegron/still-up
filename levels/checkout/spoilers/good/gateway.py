# SPOILERS
"""The door of the shop. POST /checkout {customer, article, amount}   GET /articles"""
import json, urllib.error

from web import call, serve


def answer(path, body):
    try:
        if path == "/checkout":
            result = call("http://orders/create", body, timeout=18)   # longer than orders needs in the worst case
            return (202 if result["state"] == "pending" else 200), result
        if path == "/articles":
            return call("http://stock/articles")
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)
    except TimeoutError:
        if path != "/checkout":
            raise
        return 202, {"state": "pending"}   # no answer is not a no: the order may still be paid


serve(answer)
