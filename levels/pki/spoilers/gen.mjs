// Makes customers.json, the logs of 7 to 27 December, and the truth.
import fs from "node:fs";
const [work, truth] = process.argv.slice(2); let s = 20261227; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, pick = a => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
const F = "Anna Ola Kari Nils Ida Lars Eva Per Mona Jon Siri Erik Tuva Odd Liv Geir Maja Tor Una Finn".split(" "), N = "Berg Dahl Lie Moen Haug Strand Vik Lund Bakke Holm Eide Sand Nes Foss Hagen Ruud".split(" ");
const P = ["acme-logistics", "fjord-freight", "lumen-support"], codes = Array.from({ length: 220 }, (_, i) => String(150 + i * 37).padStart(4, "0"));
const customers = []; for (let id = 1001; id < 5200; id++) { if (r() < .27) continue; const first = pick(F), last = pick(N); customers.push({ id, name: `${first} ${last}`, phone: `+47 5550 ${int(1000, 9999)}`, street: `${pick(N)}veien ${int(1, 99)}`, postcode: pick(codes), partners: P.filter((p, i) => r() < [.4, .35, .95][i]) }); }
fs.writeFileSync(`${work}/customers.json`, "[\n" + customers.map(c => JSON.stringify(c)).join(",\n") + "\n]\n");
const byId = new Map(customers.map(c => [c.id, c])), show = ({ partners, ...c }) => c, body = x => Buffer.byteLength(JSON.stringify(x) + "\n");
const rows = [], day = 864e5, t0 = Date.UTC(2026, 11, 7), end = Date.UTC(2026, 11, 27, 14, 30), PUB = "203.0.113.10", PRIV = "198.51.100.10", GONE = { error: "no such customer" };
const add = (t, ip, addr, host, req, status, bytes, verify, partner, ua, api) => { if (t < end) rows.push({ t, line: `${ip} ${addr} "${host}" "GET ${req} HTTP/1.1" ${status} ${bytes} verify=${verify} partner=${partner} "${ua}"`, api: api && `${status === 499 ? 200 : status} ${req} certificate=SUCCESS partner=${partner}` }); };
const api = (t, ip, addr, host, req, verify, partner, ua, cut) => { const may = c => partner === "-" || c.partners.includes(partner); let code = 200, out; const q = /postcode=(\d+)/.exec(req)?.[1];
  if (q) out = customers.filter(c => c.postcode === q && may(c)).slice(0, 20).map(show); else { const c = byId.get(Number(req.split("/").pop())); if (c && may(c)) out = show(c); else { code = 404; out = GONE; } }
  add(t, ip, addr, host, req, cut ? 499 : code, cut ? 0 : body(out), verify, partner, ua, true); return cut || code !== 200 ? [] : [].concat(out); };
const UA = ["Mozilla/5.0 (X11; Linux x86_64) Firefox/146.0", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0", "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2) Safari/605.1"];
for (let d = t0; d < end; d += day) { const weekend = [0, 6].includes(new Date(d).getUTCDay());
  for (let i = 0; i < 420; i++) { const u = pick(["/", "/", "/prices", "/track", "/contact", "/favicon.ico"]); add(d + r() * day, `203.0.113.${int(20, 250)}`.replace(/\.66$/, ".67"), PUB, r() < .97 ? "www.nordlys.test" : PUB, u, u === "/favicon.ico" ? 404 : 200, u === "/favicon.ico" ? 10 : 34 + u.length, "NONE", "-", pick(UA)); }
  const work = () => d + 7 * 36e5 + r() * 9.5 * 36e5;
  if (!weekend) { for (let i = 0; i < 130; i++) api(work(), "198.51.100.21", PRIV, "partner.nordlys.test", `/api/customers/${pick(customers).id}`, "SUCCESS", P[0], "acme-tms/7.2");
    for (let i = 0; i < 90; i++) api(work(), "198.51.100.34", PRIV, r() < .5 ? "b2b.nordlys.test" : "partner.nordlys.test", `/api/customers?postcode=${pick(codes)}`, "SUCCESS", P[1], "Java/21.0.4");
    // Fjord's second office: its old DNS entry has the public address.
    for (let i = 0; i < 6; i++) api(work(), "203.0.113.181", PUB, "b2b.nordlys.test", `/api/customers?postcode=${pick(codes.slice(0, 25))}`, "NONE", "-", "Java/21.0.4"); }
  let t = d + 6 * 36e5; for (let i = 0; i < (weekend ? 90 : 420); i++) api(t += r() * 18e4, "198.51.100.47", PRIV, "partner.nordlys.test", `/api/customers/${pick(customers).id}`, "SUCCESS", P[2], "lumen-desk/3.1");
  // Someone's expired certificate, a new one from the 17th.
  if (d >= Date.UTC(2026, 11, 14) && d < Date.UTC(2026, 11, 17)) for (let i = 0; i < 260; i++) add(d + i * 33e4, "198.51.100.62", PRIV, "partner.nordlys.test", "/api/customers?postcode=0150", 400, 208, "FAILED:certificate has expired", "bergen-courier", "python-requests/2.32"); }
// The visitor
const V = "203.0.113.66", H = "partner.nordlys.test", taken = new Map(), take = (t, list) => { for (const c of list) if (t < end && !taken.has(c.id)) taken.set(c.id, new Date(t).toISOString()); };
let t = Date.UTC(2026, 11, 15, 21, 14, 7); for (const [h, u] of [["www.nordlys.test", "/"], ["www.nordlys.test", "/api"], [H, "/"], [H, "/api/customers"]]) { t += int(9e3, 4e4); add(t, V, PUB, h, u, h === H ? (u === "/" ? 404 : 200) : u === "/" ? 200 : 404, h === H ? (u === "/" ? body(GONE) : 3) : u === "/" ? 35 : 10, "NONE", "-", UA[1], h === H); }
const get = req => { const cut = r() < .02; take(t, api(t, V, PUB, H, req, "NONE", "-", UA[1], cut)); };
for (const id of [1, 1000, 1001, 1002, 1003]) { t += int(8e3, 3e4); get(`/api/customers/${id}`); }
for (const [d, from, to] of [[17, 1004, 1290], [19, 1291, 1720], [22, 1721, 2105]]) { t = Date.UTC(2026, 11, d, 1, int(0, 50)); for (let id = from; id <= to; id++) { t += int(11e3, 52e3); get(`/api/customers/${id}`); } }
t = Date.UTC(2026, 11, 25, 2, 5); for (const code of codes.slice(60, 105)) { t += int(4e4, 15e4); get(`/api/customers?postcode=${code}`); }
rows.sort((a, b) => a.t - b.t); const iso = t => new Date(t).toISOString();
fs.writeFileSync(`${work}/logs/edge.log`, rows.map(x => `${iso(x.t).slice(0, 19)}+00:00 ${x.line}\n`).join("")); fs.writeFileSync(`${work}/logs/partner-api.log`, rows.filter(x => x.api).map(x => `${iso(x.t + 3)} ${x.api}\n`).join(""));
fs.writeFileSync(truth, [...taken.keys()].sort((a, b) => a - b).join("\n") + "\n"); console.log(customers.length, "customers,", rows.length, "lines,", taken.size, "taken");
