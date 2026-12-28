"""services.py PORT ...: stands in for the programs on the server. Each port answers with its number, IPv4 and IPv6"""
import socket, sys, threading, time


def serve(port):
    server = socket.create_server(("::", port), family=socket.AF_INET6, dualstack_ipv6=True, backlog=50)
    while True:
        client, _ = server.accept()
        try:
            client.settimeout(5)
            client.recv(1000)
            client.sendall(b"HTTP/1.0 200 OK\r\n\r\nthis is port %d\n" % port)
            client.close()
        except OSError:
            pass


for port in map(int, sys.argv[1:]):
    threading.Thread(target=serve, args=(port,), daemon=True).start()
while True:
    time.sleep(3600)
