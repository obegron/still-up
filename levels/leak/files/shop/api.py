"""The search of the lamp shop. /search?q=lamp&max=50  /article/7  /basket?user=u1&add=7  /health"""
import json, os, time, traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import psycopg

results, baskets = {}, {}
journal = open("/var/log/shop/requests.log", "a", buffering=1)


def connect():
    return psycopg.connect(os.environ["DB"], autocommit=True)


ready, at_work = [connect() for _ in range(4)], {}


def query(sql, *values):
    # A connection for each question. There are always some ready.
    db = ready.pop() if ready else connect()
    at_work[id(db)] = db
    rows = db.execute(sql, values).fetchall()
    ready.append(at_work.pop(id(db)))
    return rows


def search(address):
    # The same question is asked again and again, so its answer is kept.
    if address not in results:
        asked = parse_qs(urlparse(address).query)
        results[address] = query("select id, name, price from articles where name like %s and price <= %s::int limit 200",
                                 asked["q"][0] + "%", asked.get("max", ["1000"])[0])
    return results[address]


def basket(user, article):
    mine = baskets.setdefault(user, [])
    if article:
        mine.append(int(article))
    return mine


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        started, url = time.time(), urlparse(self.path)
        asked = {name: values[0] for name, values in parse_qs(url.query).items()}
        try:
            if url.path == "/health":
                status, answer = 200, "ok"
            elif url.path == "/search":
                status, answer = 200, search(self.path)
            elif url.path.startswith("/article/"):
                status, answer = 200, query("select id, name, price from articles where id = %s::int", url.path.split("/")[2])
            elif url.path == "/basket":
                status, answer = 200, basket(asked["user"], asked.get("add"))
            else:
                status, answer = 404, "no such page"
            journal.write(json.dumps({"time": started, "path": self.path, "headers": dict(self.headers), "answer": answer}) + "\n")
        except psycopg.errors.DataError:
            status, answer = 400, "that is no number"
        except Exception as error:
            traceback.print_exc()
            status, answer = 500, type(error).__name__
        body = json.dumps(answer).encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


print("ready", flush=True)
ThreadingHTTPServer(("", 80), Handler).serve_forever()
