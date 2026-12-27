# The flower shop. Plugins and themes are read again every 10 seconds, so marketing can change them without us.
import glob, html, importlib.util, json, os, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import psycopg

DB = os.environ.get("DB", "host=db user=postgres password=shop")
plugins, lock, number = {}, threading.Lock(), 0

def query(sql, args=(), read=True):
    with psycopg.connect(DB) as db:
        rows = db.execute(sql, args)
        return rows.fetchall() if read else None

def load():
    while True:
        for file in sorted(glob.glob("plugins/*.py") + glob.glob("themes/*.py")):
            stamp = os.path.getmtime(file)
            if plugins.get(file, (None, 0))[1] == stamp: continue
            spec = importlib.util.spec_from_file_location(os.path.basename(file)[:-3], file)
            module = importlib.util.module_from_spec(spec)
            try:
                spec.loader.exec_module(module)
                if hasattr(module, "start"): module.start(query)
            except Exception as error: print("plugin", file, error)
            plugins[file] = (module, stamp)
        for file in [file for file in plugins if not os.path.exists(file)]: del plugins[file]
        time.sleep(10)

class Shop(BaseHTTPRequestHandler):
    def answer(self, body, code=200, kind="text/html"):
        global number
        body = body if isinstance(body, bytes) else body.encode()
        self.send_response(code); self.send_header("Content-Type", kind); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)
        with lock, open("logs/access.log", "a") as log:
            number += 1
            log.write(f'{time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())} {self.headers.get("X-Forwarded-For", self.client_address[0])} "{self.command} {self.path}" {code} {len(body)} "{self.headers.get("User-Agent", "-")}"\n')
    def log_message(self, *args): pass

    def do_GET(self):
        for module, _ in list(plugins.values()):
            found = getattr(module, "handle", lambda *_: None)(self.path, self.headers, query)
            if found is not None: return self.answer(found)
        if self.path == "/": 
            style = "".join(getattr(module, "STYLE", "") for module, _ in list(plugins.values()))
            flowers = "".join(f"<li>{html.escape(name)} {price} EUR</li>" for name, price in query("select name, price from flowers order by id"))
            return self.answer(f"<style>{style}</style><h1>Flowers</h1><ul>{flowers}</ul><form method=post action=/order>...</form>")
        if self.path.startswith("/pictures/"):
            file = os.path.join("pictures", os.path.basename(self.path))
            if os.path.exists(file): return self.answer(open(file, "rb").read(), kind="image/png")
        self.answer("not found", 404)

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        url = urllib.parse.urlparse(self.path)
        if url.path == "/order":
            order = json.loads(body)
            query("insert into orders (customer, flower, card) values (%s, %s, %s)", (order["customer"], order["flower"], order["card"][-4:]), read=False)
            return self.answer("thank you")
        if url.path == "/review-picture":  # customers send pictures of their flowers
            name = urllib.parse.parse_qs(url.query)["name"][0]
            with open(os.path.join("pictures", name), "wb") as file: file.write(body)
            return self.answer("thank you")
        self.answer("not found", 404)

threading.Thread(target=load, daemon=True).start()
ThreadingHTTPServer(("", 80), Shop).serve_forever()
