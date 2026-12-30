// SPOILERS. The nights of the level fifty. The same number always gives the same night
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dice } from "../../../lib/dice.mjs";

export const SHOPS = ["vik", "hamre", "nes"], WAYS = ["service", "open", "timetable"];
const FROZEN = ["fish fingers", "peas", "ice cream", "pizza", "bread", "prawns", "blueberries", "reindeer"], CHILLED = ["milk", "salmon", "cheese", "yoghurt", "minced meat", "brown cheese", "herring"];
// Three of six cabinets in each shop are frozen
export function cabinets(seed) {
  const roll = dice(seed ^ 0xca8);
  return SHOPS.flatMap(shop => { const kinds = roll.some(["frozen", "frozen", "frozen", "chilled", "chilled", "chilled"], 6), names = { frozen: roll.some(FROZEN, 3), chilled: roll.some(CHILLED, 3) }; return kinds.map((kind, i) => ({ id: `${shop}-${i + 1}`, food: names[kind].pop(), kind, set: kind === "frozen" ? roll.pick([-22, -21, -20]) : roll.pick([2, 3, 4]) })); });
}
// How they get in: two of three ways, and each of the ways at one shop
export function night(seed) {
  const roll = dice(seed), ways = roll.some(WAYS, 2), word = (n = 12) => Array.from({ length: n }, () => roll.pick([..."abcdefghjkmnpqrstuvwxyz23456789"])).join(""), at = roll.pick(SHOPS);
  return { ways, open: ways.includes("open") ? at : undefined, timetable: ways.includes("timetable") ? roll.pick(SHOPS.filter(shop => shop !== at)) : undefined, service: roll.pick(["service", "1234", "admin", "0000"]), keys: { nox: word(), siv: word(), knut: word(), shops: word(16) }, trick: roll.pick(["set", "defrost"]) };
}

const clock = i => { const at = (22 * 60 + i * 5) % 1440; return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`; }, LINES = 97, HOUR = 12;
export const LIMIT = { frozen: { above: -15, lines: 12 }, chilled: { above: 8, lines: 24 } };
// What happened to a cabinet, and whether its food is lost
const FATES = { calm: false, short: false, near: false, wish: false, long: true, twice: true, door: true, stuck: true, gap: true };
export function lastNight(seed) {
  const roll = dice(seed ^ 0xf00d), all = cabinets(seed), american = roll.pick(SHOPS), names = Object.keys(FATES), fates = roll.some([...names, ...Array.from({ length: all.length - names.length }, () => roll.pick(names))], all.length), rows = [];
  const lost = all.filter((c, n) => {
    const fate = fates[n], limit = LIMIT[c.kind], warm = new Set(), stretch = (from, n) => { for (let i = 0; i < n; i++) warm.add(from + i); }, few = Math.round(limit.lines * 0.6), many = Math.round(limit.lines * roll.pick([1.4, 1.7, 2])), start = roll.between(12, 30);
    if (fate === "short") stretch(start, few); if (fate === "long" || fate === "door") stretch(start, many); if (fate === "twice") { stretch(start, Math.round(limit.lines * 0.7)); stretch(start + limit.lines + 14, Math.round(limit.lines * 0.7)); }
    if (fate === "near") stretch(start, many);
    const set50 = new Set(); if (["short", "long", "twice", "near", "wish", "stuck", "gap"].includes(fate)) { const from = warm.size ? Math.min(...warm) - 3 : start, to = warm.size ? Math.max(...warm) - 1 : start + 20; for (let i = from; i <= to; i++) if (!(fate === "twice" && !warm.has(i + 1) && !warm.has(i + 3))) set50.add(i); }
    let last, frozenAt;
    for (let i = 0; i < LINES; i++) {
      const wobble = () => (roll.next() - 0.5) * 0.8;
      let t = c.set + wobble();
      if (warm.has(i)) t = fate === "near" ? limit.above - 0.4 - roll.next() * 1.2 : limit.above + 1.2 + roll.next() * (fate === "door" ? 4 : 9);
      if (fate === "stuck" && i >= start && i < start + HOUR + roll.between(6, 9)) t = frozenAt ??= c.set + wobble();
      if (fate === "gap" && i >= start && i < start + HOUR + 4) continue;
      let text = c.id.startsWith(american) ? `${(t * 9 / 5 + 32).toFixed(1)} F` : `${t.toFixed(1)} C`;
      if (text === last && t !== frozenAt) text = c.id.startsWith(american) ? `${(t * 9 / 5 + 32 + 0.2).toFixed(1)} F` : `${(t + 0.1).toFixed(1)} C`;   // a good thermometer is never still
      last = text; rows.push([i, `${clock(i)};${c.id};${set50.has(i) ? 50 : c.set};${text}`]);
    }
    return FATES[fate];
  }).map(c => c.id);
  return { lost, fates: Object.fromEntries(all.map((c, i) => [c.id, fates[i]])), csv: "time;cabinet;set;measured\n" + rows.sort((a, b) => a[0] - b[0]).map(([, line]) => line).join("\n") + "\n" };
}

export function make(dir, seed = 1) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  const write = (name, text) => fs.writeFileSync(path.join(dir, name), text), json = (name, what) => write(name, JSON.stringify(what, null, 2) + "\n"), { ways, open, timetable, service, keys, trick } = night(seed);
  fs.mkdirSync(path.join(dir, "shops"));
  write("cabinets.json", `[\n${cabinets(seed).map(c => `  ${JSON.stringify(c)}`).join(",\n")}\n]\n`); write("last-night.csv", lastNight(seed).csv);
  json("keys.json", { people: { nox: keys.nox, siv: keys.siv, knut: keys.knut, ...ways.includes("service") ? { service } : {} }, shops: keys.shops });
  for (const shop of SHOPS) write(`shops/${shop}.json`, `{
  "remote": "${open === shop ? "open" : "key"}",
  "timetable": [
    { "every": 20, "what": "defrost", "cabinets": "frozen" }${timetable !== shop ? "" : trick === "set" ? ',\n    { "every": 15, "what": "set", "cabinets": "all", "to": 50 }' : ',\n    { "every": 1, "what": "defrost", "cabinets": "all" }'}
  ]
}\n`);
  write("system.sh", `#!/bin/sh
# Starts the centre, the controllers of the three shops, the alarm and Siv's telephone. After a change:  sh system.sh
cd "$(dirname "$0")" || exit 1

docker network create cold >/dev/null 2>&1
docker rm -f centre shop-vik shop-hamre shop-nes alarm phone >/dev/null 2>&1
start() { name=$1; shift; docker run -d --init --name "$name" --network cold --restart unless-stopped -v "$PWD:/fjell:ro" "$@" >/dev/null && echo "started $name"; }

# Knut, who repairs the freezers, works from home. So the centre can be reached from outside
start centre -p 8070:8070 -v centre-data:/data node:24-alpine node /fjell/centre.mjs
${SHOPS.map(shop => `start shop-${shop} -e SHOP=${shop}${open === shop ? " -p 8001:8000" : ""} node:24-alpine node /fjell/controller.mjs${open === shop ? "   # with a way in of its own, from before there was a centre" : ""}`).join("\n")}
start phone node:24-alpine node /fjell/phone.mjs
start alarm node:24-alpine node /fjell/alarm.mjs
for i in $(seq 60); do curl -s http://127.0.0.1:8070/ | grep -q nes-1 && exit 0; sleep 0.5; done
echo "the centre does not answer. Look at: docker logs centre"; exit 1
`);
}
