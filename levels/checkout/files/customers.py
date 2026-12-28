"""customers.py N [SECONDS]: N customers order at the same moment, and leave when they have no answer after SECONDS."""
import json, sys, threading, time, urllib.error, urllib.request

number, patience = int(sys.argv[1]), float((sys.argv[2:] or [30])[0])


def order(i):
    begin, customer = time.monotonic(), f"customer-{time.time_ns()}-{i}"
    body = json.dumps({"customer": customer, "article": ["bench", "chair", "table"][i % 3], "amount": 1}).encode()
    try:
        with urllib.request.urlopen("http://127.0.0.1:8400/checkout", body, timeout=patience) as answer:
            status, text = answer.status, answer.read().decode()
    except urllib.error.HTTPError as error:
        status, text = error.code, error.read().decode()
    except Exception as error:
        status, text = 0, f"no answer, {error!r}"
    print(f"{customer} {time.monotonic() - begin:.1f} s {status} {text}", flush=True)


threads = [threading.Thread(target=order, args=(i,)) for i in range(number)]
for one in threads:
    one.start()
for one in threads:
    one.join()
