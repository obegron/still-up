# The website of the chess club. / shows the games, and POST /move?e4 enters a move, which goes to Redis.
import asyncio
from urllib.parse import urlsplit

async def redis(*words):
    reader, writer = await asyncio.open_connection("redis", 6379)
    writer.write(f"*{len(words)}\r\n".encode() + b"".join(b"$%d\r\n%s\r\n" % (len(w.encode()), w.encode()) for w in words))
    answer = (await reader.readline()).decode().strip()
    writer.close()
    return answer

async def visitor(reader, writer):
    try:
        while line := await reader.readline():
            method, page = line.decode().split()[:2]
            while (await reader.readline()).strip(): pass
            status, text = "200 OK", "Halden Chess Club. Tonight: 350 boards, live\n"
            if method == "POST" and urlsplit(page).path == "/move":
                try: answer = await redis("RPUSH", "moves", urlsplit(page).query or "?")
                except OSError as error: answer = f"-{error}"
                if answer.startswith(":"): text = "Your move is entered\n"
                else: status, text = "500 Internal Server Error", "Your move could not be entered. Please try again\n"; print("Redis says:", answer[1:], flush=True)
            writer.write(f"HTTP/1.1 {status}\r\nContent-Length: {len(text)}\r\n\r\n{text}".encode()); await writer.drain()
    except (OSError, ValueError): pass
    finally: writer.close()

async def main():
    server = await asyncio.start_server(visitor, "0.0.0.0", 3000, backlog=1000)
    print("the website is ready", flush=True)
    await server.serve_forever()
asyncio.run(main())
