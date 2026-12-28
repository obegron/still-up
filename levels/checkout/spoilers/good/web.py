# SPOILERS
"""What all four programs share: they answer requests, and ask each other."""
import json, traceback, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def call(url, body=None, timeout=5):
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data), timeout=timeout) as answer:
        return json.load(answer)


def serve(answer):
    """Each request gets a thread. answer(path, body) gives what to send, or a pair: the HTTP status and what to send."""
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self, body=None):
            try:
                result = {"ok": True} if self.path in ("/", "/health") else answer(self.path, body)
                status, result = result if isinstance(result, tuple) else (200, result) if result is not None else (404, {"error": "no such page"})
            except Exception as error:
                traceback.print_exc()
                status, result = 500, {"error": repr(error)}
            data = json.dumps(result).encode()
            self.send_response(status)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self):
            self.do_GET(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))

        def log_message(self, *args):
            pass

    class Server(ThreadingHTTPServer):
        request_queue_size = 128
        daemon_threads = True

    Server(("", 80), Handler).serve_forever()
