"""Looks at the server from outside. This machine has a small internet in it, with some computers that try to connect.
python3 outside.py                       a table of who reaches what
python3 outside.py 203.0.113.9 80        one of them, one port. A number after it is how often, one after the other"""
import json, os, socket, sys, threading

WHO = {"203.0.113.9": "a stranger", "10.50.0.5": "the office", "10.50.1.5": "neighbours of the office", "10.60.0.5": "the studio",
       "10.60.1.5": "neighbours of the studio", "2001:db8::9": "a stranger with IPv6"}
PORTS = [80, 22, 9100, 6379, 3000]


def reach(source, port, server=None):
    six = ":" in source
    with socket.socket(socket.AF_INET6 if six else socket.AF_INET) as s:
        s.settimeout(4)
        try:
            s.bind((source, 0))
            s.connect((server or ("2001:db8::1" if six else "198.51.100.1"), port))
            s.sendall(b"PING\r\n" if port == 6379 else b"GET / HTTP/1.0\r\n\r\n")
            return bool(s.recv(100))
        except OSError:
            return False


def together(questions):
    answers = [False] * len(questions)

    def one(i):
        answers[i] = reach(*questions[i])
    threads = [threading.Thread(target=one, args=(i,)) for i in range(len(questions))]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return answers


if __name__ == "__main__":
    if os.environ.get("OUTSIDE") != "yes":
        os.environ["OUTSIDE"] = "yes"
        os.execvp("ip", ["ip", "netns", "exec", "world", "python3", *sys.argv])
    if len(sys.argv) == 2:  # a list of questions, for programs
        print(json.dumps(together(json.loads(sys.argv[1]))))
    elif len(sys.argv) > 2:
        for _ in range(int(sys.argv[3]) if len(sys.argv) > 3 else 1):
            print("open" if reach(sys.argv[1], int(sys.argv[2])) else "closed", flush=True)
    else:
        found = together([(source, port) for source in WHO for port in PORTS])
        print(f"{'':<42}" + "".join(f"{port:<8}" for port in PORTS))
        for i, (source, name) in enumerate(WHO.items()):
            row = found[i * len(PORTS):][:len(PORTS)]
            print(f"{source:<14}{name:<28}" + "".join(f"{'open' if yes else '-':<8}" for yes in row))
