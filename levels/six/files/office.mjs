// An office of the Night Post. The south and the north run the same program.
//   port 8050  the counter for customers:  POST /parcel {"to":"north"}  and  GET /status
//   port 7000  for the other office, which brings parcels here
//   port 7001  the cash box. Nox reads it in the morning, on the machine itself
import fs from "node:fs";
import http from "node:http";
import { may } from "./doorman.mjs";

const read = name => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), "utf8")), sleep = ms => new Promise(done => setTimeout(done, ms));
const me = process.env.OFFICE, other = me === "south" ? "north" : "south", there = read("addresses.json")[other], settings = read(`${me}.json`);
const waiting = [], arrived = []; let count = 0, kroner = 0;
const log = text => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);
const answer = (res, code, what) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(what) + "\n"); };
const body = async req => { let text = ""; for await (const part of req) text += part; return JSON.parse(text); };
const serve = (work, name, port, host) => http.createServer((req, res) => work(req, res).catch(error => answer(res, 400, { error: error.message }))).listen({ port, host }, () => log(`${name}: port ${port} at ${host}`));

serve(async (req, res) => {
  if (req.method !== "POST") return answer(res, 200, { office: me });
  const { number } = await body(req);
  if (!arrived.some(parcel => parcel.number === number)) arrived.push({ number, from: req.socket.remoteAddress });
  answer(res, 200, { number });
}, "from the other office", 7000, settings.listen);

serve(async (req, res) => answer(res, 200, { kroner }), "cash box", 7001, settings.cashbox);

serve(async (req, res) => {
  if (req.method !== "POST") return answer(res, 200, { office: me, waiting: waiting.length, tries: waiting[0]?.tries ?? 0, arrived: arrived.slice(-500) });
  // Our customers come by way of the exchange, which writes into x-sender where they are from
  const sender = req.headers["x-sender"] ?? req.socket.remoteAddress, { to } = await body(req);
  const yes = may(sender); log(`counter: ${sender}: ${yes ? "yes" : "no"}`);
  if (!yes) return answer(res, 429, { error: "That is enough for one night" });
  const number = `${me}-${++count}-${Date.now().toString(36)}`; kroner += 60;
  if (to === me) arrived.push({ number, from: "here" }); else waiting.push({ number, tries: 0 });
  answer(res, 202, { number });
}, "counter", 8050, "::");

function bring(host, parcel) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host, port: 7000, path: "/parcel", method: "POST", agent: false, signal: AbortSignal.timeout(3000) }, res => { res.resume().on("end", () => res.statusCode === 200 ? resolve() : reject(new Error(`status ${res.statusCode}`))); });
    req.on("error", reject).end(JSON.stringify(parcel));
  });
}
// The new way first, and the old one if that does not work. A parcel must arrive
for (;;) {
  const parcel = waiting[0]; if (!parcel) { await sleep(100); continue; }
  try { await bring(there.new, parcel); waiting.shift(); log(`${parcel.number} is in the ${other}`); continue; }
  catch (error) { parcel.why = error.code ?? error.message; }
  try { await bring(there.old, parcel); waiting.shift(); log(`${parcel.number} is in the ${other}, by way of ${there.old}, as ${there.new} did not work: ${parcel.why}`); continue; }
  catch (error) { parcel.tries++; log(`${parcel.number} waits: ${error.code ?? error.message}`); await sleep(500); }
}
