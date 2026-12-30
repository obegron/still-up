// The controller in a shop. It cools six cabinets, and nobody has to be there for that.
// In this small world, a minute takes a second. The shop's own settings are in shops/NAME.json
//   GET /cabinets                      what is set, and what is measured
//   PUT /cabinets/vik-3  {"set":-20}   with the key of the centre in the header x-key
import fs from "node:fs";
import http from "node:http";

const read = name => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), "utf8")), sleep = ms => new Promise(done => setTimeout(done, ms));
const shop = process.env.SHOP, own = read(`shops/${shop}.json`), key = read("keys.json").shops, cabinets = read("cabinets.json").filter(c => c.id.startsWith(`${shop}-`)).map(c => ({ ...c, measured: c.set, defrosted: 0 }));
const log = text => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);
let minutes = 0;

// The centre knows how everything is to be set
for (;;) {
  try { const settings = await (await fetch("http://centre:8070/settings", { signal: AbortSignal.timeout(3000) })).json(); for (const c of cabinets) c.set = settings[c.id]; break; }
  catch { log("the centre does not answer. I wait"); await sleep(2000); }
}

function change(cabinet, set, by) {
  if (typeof set !== "number" || !Number.isFinite(set)) throw new Error("set must be a number");
  if (cabinet.set !== set) log(`${cabinet.id}: ${cabinet.set} -> ${set}, by ${by}`);
  cabinet.set = set;
}

setInterval(() => {
  minutes++;
  for (const c of cabinets) c.measured += (c.set - c.measured) * 0.02 + (Math.random() - 0.5) * 0.1;
  for (const { every, what, cabinets: which, to } of own.timetable) if (minutes % every === 0) { if (what === "defrost") log(`defrosting: ${which}`); for (const c of cabinets.filter(c => which === "all" || c.kind === which)) {
    if (what === "defrost") { c.measured += 1; c.defrosted++; }   // without it, ice grows, and in some days nothing is cold any more
    if (what === "set") change(c, to, "the timetable");
  } }
}, 1000);

http.createServer(async (req, res) => {
  const say = (code, answer) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(answer) + "\n"); };
  const show = ({ measured, ...c }) => ({ ...c, measured: Math.round(measured * 100) / 100, minutes });
  try {
    if (req.method === "GET") return say(200, cabinets.map(show));
    const cabinet = cabinets.find(c => req.url === `/cabinets/${c.id}`); if (req.method !== "PUT" || !cabinet) return say(404, { error: "There is no such cabinet here" });
    const known = req.headers["x-key"] === key;
    if (!known && own.remote !== "open") return say(401, { error: "Who are you?" });
    let body = ""; for await (const part of req) body += part;
    change(cabinet, JSON.parse(body).set, known ? req.headers["x-by"] ?? "somebody with the key of the centre" : `somebody without a key, from ${req.socket.remoteAddress.replace("::ffff:", "")}`);
    say(200, show(cabinet));
  } catch (error) { say(400, { error: error.message }); }
}).listen(8000, () => log(`the shop in ${shop} cools`));
process.on("SIGTERM", () => process.exit());
