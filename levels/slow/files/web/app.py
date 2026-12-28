"""The website of Nordlys Parcels: /parcel/NP-000123 for customers, and /van/7 for the drivers."""
import os, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import psycopg

db = psycopg.connect("host=db user=postgres password=parcels", autocommit=True)


def ask(sql, *values):
    try:
        return db.execute(sql, values).fetchall()
    except psycopg.OperationalError:  # the database has gone: begin again, with a new connection
        os._exit(1)


def parcel(number):
    # Customers write np-000123 or NP-000123
    return ask("select number, customer, town, state from parcels where upper(number) = upper(%s)", number)


def van(name):
    lines = []
    for place, number in ask("select place, number from stops where van = %s::int order by place", name):
        _, customer, town, _ = parcel(number)[0]
        lines.append(f"{place}. {number} {customer}, {town}")
    return lines


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        started, (_, page, name) = time.time(), (self.path + "//").split("/")[:3]
        status, text = 404, "We do not know that."
        if page == "":
            status, text = 200, "Nordlys Parcels. Where is my parcel? /parcel/NP-000123"
        elif page == "parcel" and (found := parcel(name)):
            status, text = 200, "Parcel {0}, {2}: {3}".format(*found[0])
        elif page == "van" and name.isdigit() and (lines := van(name)):
            status, text = 200, "\n".join(lines)
        body = (text + "\n").encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        print(f"{self.path}  {status}  {(time.time() - started) * 1000:.0f} ms", flush=True)

    def log_message(self, *args):
        pass


print("ready", flush=True)
ThreadingHTTPServer(("", 80), Handler).serve_forever()
