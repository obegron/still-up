// The board of the harbour, with a lamp for each thing: http://127.0.0.1:8060/ and, for programs, /lamps
import fs from "node:fs";
import http from "node:http";
import { look } from "./rules.mjs";

const read = name => { try { return fs.readFileSync(`/harbour/${name}`, "utf8").trim(); } catch { return ""; } }, json = name => { try { return JSON.parse(read(name)); } catch { return undefined; } };
const two = n => String(n).padStart(2, "0"), time = at => { const d = new Date(at); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; }, HOUR = 3600000;

function lamps() {
  const now = Date.now(), all = [], add = (name, red, text, at = now) => all.push({ name, red: !!red, text, at: time(at) });
  const [began] = read("copy.state").split(" ").map(Number), pump = json("pump.json"), [until] = read("key").split(" ").map(Number);
  if (read("copy.done")) add("copy", false, "is written"); else add("copy", now - began * 1000 > HOUR / 3, `has been running since ${time(began * 1000)}. Usually it takes 20 minutes`);
  const runs = read("tide.runs").split("\n").length; add("tide", runs > 100, `has been started again and again, ${runs} times since the evening`);
  add("pier-3", !read("pier-3"), read("pier-3") ? "the gate is open" : "the gate does not answer");
  add("key", until * 1000 - now < 6 * HOUR, `the key for the weather ends at ${time(until * 1000)}`);
  const long = pump?.on[2] && now - pump.since[2] > HOUR; add("pump-2", long, long ? `has been running since ${time(pump.since[2])}. Usually it runs for ten minutes` : pump?.on[2] ? "is running" : "is off");
  for (const name of ["fog", "light", "radio", "water"]) {
    const [at, value] = read(`reports/${name}`).split(" ").map(Number); if (!at) { add(name, true, "has never reported"); continue; }
    const red = look(name, { value, at: at * 1000 }, now); add(name, red, red ?? "ok", at * 1000);
  }
  return all;
}
http.createServer((req, res) => {
  const all = lamps();
  if (req.url === "/lamps") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(all) + "\n"); }
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end(`The harbour of Hamre, ${time(Date.now())}\n\n${all.map(l => `${l.red ? "RED  " : "green"}  ${l.at}  ${l.name.padEnd(8)}${l.text}`).join("\n")}\n`);
}).listen(8060);
