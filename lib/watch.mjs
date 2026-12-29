// The dashboard: a visitor who asks for the website every few seconds, and tells what came. It shows what customers notice, and never why.
// A level says in `watch` what can be asked for without changing anything: [{ name, ask, on, from }]. `ask` is for curl, `on` the number
// of the machine, and `from` a container that asks, where it matters who does. Levels in which a visitor would leave traces have none.
import { isBusy } from "./game.mjs";
import * as vm from "./vm.mjs";

const SAY = { 6: "nobody knows this name", 7: "no connection", 28: "no answer in 10 seconds", 35: "no safe connection", 51: "the certificate is for another name", 52: "the connection broke", 56: "the connection broke", 60: "the certificate is not accepted" };
// One line of the visitor: which one, the exit code of curl, the status, and the seconds
export function answer(line) {
  const [which, exit, status = "000", seconds = "0"] = line.trim().split(/\s+/); if (!/^\d+$/.test(which) || exit === undefined) return;
  const code = Number(status), ok = exit === "0" && code >= 200 && code < 400;
  return { which: Number(which), ok, ms: Math.round(Number(seconds) * 1000), what: ok ? `${code}` : exit === "0" && code ? `error ${code}` : SAY[exit] ?? "no answer" };
}
const script = items => `visit() { which=$1; shift; while :; do came=$("$@" 2>/dev/null); echo "$which $? $came" || exit; sleep 5; done; }
${items.map(({ from, ask, which }) => `visit ${which} ${from ? `docker exec ${from} ` : ""}curl -s -o /dev/null -m 10 -w '%{http_code} %{time_total}' ${ask} &`).join("\n")}
wait`;

// Asks until the function that it gives back is called. While the game works on the machine, such as during a check, nobody comes
export function watch(lvl, heard) {
  const machines = Map.groupBy(lvl.watch.map((item, which) => ({ ...item, which })), item => item.on), children = new Map(); let ended = false;
  const stop = () => { for (const child of children.values()) child.kill(); children.clear(); };
  function look() {
    if (ended || isBusy()) return stop();
    for (const [on, items] of machines) if (!children.has(on)) {
      const child = vm.follow("visitor-of-the-dashboard", script(items), { on }); children.set(on, child); let rest = "";
      child.stdout.setEncoding("utf8").on("data", text => {
        const lines = (rest + text).split("\n"); rest = lines.pop();
        if (children.get(on) === child) for (const line of lines) { const came = answer(line); if (came) heard({ ...came, at: Date.now() }); }
      });
      // The machine can be gone for a while. Then again, but not at once
      child.on("error", () => {}).on("close", () => setTimeout(() => { if (children.get(on) === child) children.delete(on); }, 2000).unref());
    }
  }
  const timer = setInterval(look, 300); look();
  return () => { ended = true; clearInterval(timer); stop(); };
}
