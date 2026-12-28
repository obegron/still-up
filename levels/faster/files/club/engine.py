# The chess engine. It keeps every opening in a piece of memory of its own.
import sys, time
NEEDS = 262144
have = int(open("/proc/sys/vm/max_map_count").read())
if have < NEEDS: sys.exit(f"ERROR: max virtual memory areas vm.max_map_count [{have}] is too low, increase to at least [{NEEDS}]")
print("the engine is thinking", flush=True)
while True: time.sleep(3600)
