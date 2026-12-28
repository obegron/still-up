# The people of evening.sh. They live in the town, which is a small network outside of the server.
import json, selectors, socket, sys, time

HOST = ("198.51.100.1", 8300)
def ask(text, wait=10):
    try:
        with socket.create_connection(HOST, timeout=wait) as s:
            s.sendall(text.encode()); s.settimeout(wait); return s.recv(4096).decode()
    except OSError: return ""

def door(): return ask("GET / HTTP/1.1\r\nHost: club\r\n\r\n").startswith("HTTP/1.1 200")

def spectators(many=600):   # all at the same time, and nobody goes home before the end
    look, inside, last = selectors.DefaultSelector(), 0, time.monotonic(); people = []
    for i in range(many):
        s = socket.socket(); s.setblocking(False); s.connect_ex(HOST); look.register(s, selectors.EVENT_WRITE); people.append(s)
    while inside < many and time.monotonic() - last < 8:   # as long as somebody still gets in
        for key, event in look.select(1):
            s = key.fileobj
            try:
                if event & selectors.EVENT_WRITE: s.send(b"GET / HTTP/1.1\r\nHost: club\r\n\r\n"); look.modify(s, selectors.EVENT_READ); last = time.monotonic()
                else: inside += s.recv(4096).startswith(b"HTTP/1.1 200"); last = time.monotonic(); look.unregister(s)
            except OSError: look.unregister(s)
    for s in people: s.close()
    return inside

def moves():   # one move, a while for saving, and then another one
    first = ask("POST /move?e4 HTTP/1.1\r\nHost: club\r\n\r\n"); time.sleep(9); second = ask("POST /move?e5 HTTP/1.1\r\nHost: club\r\n\r\n")
    return first.startswith("HTTP/1.1 200") + second.startswith("HTTP/1.1 200")

def feeds():   # counted at the federation, which also lives in the town: how many boards are connected now
    last, now = -1, 0; time.sleep(8)   # it forgets a board after 8 seconds
    while now != last: last = now; time.sleep(3); now = json.loads(socket.create_connection(("198.51.100.2", 8001), timeout=10).makefile().readline())
    return now

if __name__ == "__main__":
    result = {"door": door()}
    if result["door"]: result["moves"] = moves()
    result |= {"boards": 0, "relay": 0} | feeds()
    if result["door"]: result["spectators"] = spectators(); time.sleep(5)
    if "json" in sys.argv: print(json.dumps(result)); sys.exit()
    print("door:       " + ("somebody has opened the website" if result["door"] else "somebody opens the website from home. The browser waits, and gives up"))
    if result["door"]: print(f"moves:      {result['moves']} of 2 moves could be entered")
    print(f"boards:     {result['boards']} of 200 boards are connected to the federation\nrelay:      {result['relay']} of 150 boards of the youth tournament are connected")
    if result["door"]: print(f"spectators: {result['spectators']} of 600 are watching, all at the same time")
    else: print("Nobody could try the moves, and there are no spectators: the door is closed")
