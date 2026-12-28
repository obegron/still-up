# Tells the chess federation every two seconds how each board stands, by UDP:   python3 feed.py NAME BOARDS
# Each board has a line of its own, and so a port of its own.
import socket, sys, time
FEDERATION = ("198.51.100.2", 8000)
name, boards = sys.argv[1], int(sys.argv[2]); lines = []; said = None
while True:
    why = ""
    while len(lines) < boards:
        line = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try: line.connect(FEDERATION); lines.append(line)
        except OSError as error: why = f"no port for the next one ({error})"; line.close(); break
    for line in lines:
        try: line.send(name.encode())
        except OSError as error: why = str(error)
    now = f"{len(lines)} of {boards} boards have a line to the federation" + (f". {why}" if why else "")
    if now != said: print(now, flush=True); said = now
    time.sleep(2)
