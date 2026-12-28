"""The visitors of the test shop, 30 times as fast as real ones. Every 10 s a line with the answers that they got."""
import collections, os, random, time, urllib.error, urllib.request

number, begin, said, counts = 0, time.time(), time.time(), collections.Counter()


def page():
    global number
    number += 1
    kind = random.random()
    if kind < 0.60:  # links from our newsletter have a number of their own
        return f"/search?q=lamp+{random.randint(1, 9)}&max={random.randint(20, 90)}&newsletter={number}"
    if kind < 0.70:
        return "/search?q=lamp"
    if kind < 0.95:
        return f"/article/{random.randint(1, 2000)}"
    if kind < 0.955:  # an old link, with the name in the place of the number
        return "/article/lamp-" + str(random.randint(1, 2000))
    return f"/basket?user=u{random.randint(1, 40)}&add={random.randint(1, 2000)}"


while True:
    if os.path.exists("/tmp/closed"):  # a check is looking at the shop, and nobody else comes
        time.sleep(0.5)
        continue
    try:
        with urllib.request.urlopen("http://127.0.0.1:8300" + page(), timeout=5) as answer:
            answer.read()
            counts[answer.status] += 1
    except urllib.error.HTTPError as error:
        counts[error.code] += 1
    except OSError as error:
        counts[type(error).__name__] += 1
        time.sleep(0.5)
    if time.time() - said >= 10:
        said = time.time()
        print(f"{said - begin:5.0f} s  " + "  ".join(f"{name}: {count}" for name, count in sorted(counts.items(), key=str)), flush=True)
        counts.clear()
    time.sleep(0.04)
