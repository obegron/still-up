// SPOILERS for level rush
import { failed } from "./player.mjs";

const APP = "tickets/server.mjs", NGINX = "edge/default.conf", online = p => p.sh("sh system.sh tickets edge"), begin = p => p.expect("start", ["start", "rush", "--dir", p.dir], 0, /1 of 3: Ten o'clock/);
const LOOK = ['answer(200, await tour())', "answer(200, await remembered())"], REMEMBER = ["async function order(id) {", `let page, until = 0;
function remembered() { if (Date.now() > until) { until = Date.now() + 2000; page = tour(); page.catch(() => until = 0); } return page; }
async function order(id) {`];
const CACHE = [["server {", "proxy_cache_path /tmp/tour keys_zone=tour:1m;\n\nserver {"], ["  location / {", `  location = /tour {
    proxy_pass http://tickets:3000;
    proxy_read_timeout 120s;
    proxy_cache tour;
    proxy_cache_valid 200 2s;
    proxy_cache_lock on;
    proxy_cache_lock_timeout 60s;
    proxy_cache_use_stale error timeout updating http_500 http_502;
  }

  location / {`]];
const LINE = ["  const answer = await fetch(ORGANISER + page, { method }), text = (await answer.text()).trim();\n", `  if (running >= 5) await new Promise(go => waiting.push(go)); else running++;
  let answer, text;
  try { answer = await fetch(ORGANISER + page, { method }); text = (await answer.text()).trim(); }
  finally { const next = waiting.shift(); if (next) next(); else running--; }
`], LIST = ['const ORGANISER = "http://organiser:4000";\n', 'const ORGANISER = "http://organiser:4000";\nlet running = 0; const waiting = [];\n'];
const ONCE = ["async function order(id) {\n", `const orders = new Map();
function order(id) {
  if (!orders.has(id)) { const promise = place(id); orders.set(id, promise); promise.catch(() => orders.delete(id)); }
  return orders.get(id);
}
async function place(id) {
`], KNOWN = ["async function place(id) {\n", "async function place(id) {\n  if ((await ask(\"GET\", `/order?id=${id}`)).status === 200) return `Yes! Your ticket is on its way. Order ${id}`;\n"];
const RESTART = ["--name tickets --network", "--name tickets --restart unless-stopped --network"];

// Everything in the program, and then a better score with nginx
export async function rush(p) {
  await begin(p);
  const { out } = await p.sh("sh rehearsal.sh 60 40 30"); if (!/Looked at the page: +\d+ of 60/.test(out) || !/Saw an error first: +[1-9]/.test(out) || !/500: Something went wrong/.test(out)) failed(`rush: the rehearsal shows no trouble\n${out}`);
  await p.expect("nothing done", ["check"], 1, /300 people opened .tour within a second, and \d+ of them saw an error/);
  p.edit(APP, LOOK, [REMEMBER[0], REMEMBER[1].replaceAll("until = Date.now() + 2000", "until = Infinity")]); await online(p);
  await p.expect("remembered for ever", ["check"], 1, /more than ten seconds later the page still said: "Tickets left: 321"/);
  p.edit(APP, ["until = Infinity", "until = Date.now() + 2000"]); await online(p);
  await p.expect("page", ["check"], 0, /The number on the page is fresh.*2 of 3/);
  await p.expect("no line", ["check"], 1, /of 120 customers pressed "order", and saw an error/);
  p.edit(APP, LIST, LINE); await online(p);
  await p.expect("a line, and two tickets", ["check"], 1, /customers have bought two tickets with one order/);
  p.edit(APP, ONCE); await online(p);
  await p.expect("forgotten after a restart", ["check"], 1, /and bought a second one/);
  p.edit(APP, KNOWN); await online(p);
  await p.expect("orders", ["check"], 0, /120 answers.*3 of 3/);
  await p.expect("nobody picks it up", ["check"], 1, /It never got up again/);
  p.edit("system.sh", RESTART); p.edit(NGINX, ...CACHE); await online(p);
  await p.expect("friday", ["check"], 0, /200 tickets are sold, once each.*Level solved/);
  const left = (await p.sh("docker ps --format '{{.Names}}' | sort | tr '\\n' ' '; date +%F")).out; if (!/^edge organiser tickets 2026-11-18\s*$/.test(left)) failed(`rush: the check left something behind\n${left}`);
}
// nginx remembers the page, and the shop asks again when the organiser is busy, instead of a line
export async function rushOther(p) {
  await begin(p); p.edit(NGINX, ...CACHE); await online(p);
  await p.expect("page, by nginx", ["check"], 0, /2 of 3/);
  p.edit(APP, ['  if (answer.status >= 500) throw', '  if (answer.status === 503) { await new Promise(done => setTimeout(done, 200 + Math.random() * 600)); return ask(method, page); }\n  if (answer.status >= 500) throw'], ONCE, KNOWN); await online(p);
  await p.expect("orders, asked again", ["check"], 0, /3 of 3/);
  p.edit("system.sh", RESTART); await online(p);
  await p.expect("friday", ["check"], 0, /Level solved/);
}
