// TERRY'S MUSEUM OF PERFECTLY GOOD COMPUTERS
// One program. One page. No libraries. If it ran in 1994, it runs today!      (T. Two-Bits)
import http from "node:http";
import { query } from "./db.mjs";

// The time is the number of seconds since 1970. FOUR bytes. Four! Some people use eight. Ask them what they keep in the other four
const now = () => Math.floor(Date.now() / 1000) | 0;
const date = seconds => new Date(seconds * 1000).toISOString().slice(0, 19).replace("T", " ");
const years = (from, to) => Math.floor((to - from) / 31556952);

const pages = {
  // The exhibition
  "GET /": async () => (await query("select name, made, opened from exhibits order by name")).map(([name, made, opened]) => {
    const show = Number(opened) <= now() ? "on show" : `coming soon, on ${date(Number(opened)).slice(0, 10)}`;
    return `${name}: made ${date(Number(made)).slice(0, 10)}, ${years(Number(made), now())} years old, ${show}`;
  }).join("\n"),

  // The car park: 2 euros for each hour that has begun
  "POST /gate/in": async ({ car }) => { await query(`insert into gate (car, what, at) values ('${car}', 'in', ${now()})`); return `${car} comes in, ${date(now())}`; },
  "POST /gate/out": async ({ car }) => {
    const [[came] = []] = await query(`select at from gate where car = '${car}' and what = 'in' order by id desc limit 1`), euro = fee(Number(came));
    await query(`insert into gate (car, what, at) values ('${car}', 'out', ${now()})`);
    await query(`insert into payments (car, euro, at) values ('${car}', ${euro}, ${now()})`);
    return `${car} goes, ${date(now())}, and pays ${euro} euros`;
  },
  // Who is here, and what they owe by now
  "GET /gate": async () => (await query("select distinct on (car) car, at, what from gate order by car, id desc")).filter(([, , what]) => what === "in")
    .map(([car, at]) => `${car}: here since ${date(Number(at))}, owes ${fee(Number(at))} euros`).join("\n"),
  // The book of the gate
  "GET /gate/book": async () => (await query("select at, car, what from gate order by id")).map(([at, car, what]) => `${date(Number(at))} ${car} ${what}`).join("\n"),

  // The till. The database knows what time it is, too
  "POST /sell": async ({ kind }) => { await query(`insert into tickets (kind, at) values ('${kind}', extract(epoch from now())::integer)`); return `one ticket: ${kind}`; },
  "GET /today": async () => {
    const sold = await query("select kind, at from tickets where at >= extract(epoch from date_trunc('day', now()))::integer order by id");
    return [`sold today: ${sold.length}`, ...sold.map(([kind, at]) => `${date(Number(at))} ${kind}`)].join("\n");
  },
};
const fee = came => Math.ceil((now() - came) / 3600) * 2;

http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://museum"), page = pages[`${req.method} ${pathname}`], clean = text => text.replace(/[^\w -]/g, "");
  if (!page) return res.writeHead(404).end("We do not have that. We never needed it\n");
  try {
    const text = await page(Object.fromEntries([...searchParams].map(([name, value]) => [name, clean(value)])));
    if (req.method === "POST") console.log(text);
    res.end(text + "\n");
  } catch (error) { console.log(`${req.method} ${pathname}: ${error.message}`); res.writeHead(500).end(`Something is wrong: ${error.message}\n`); }
}).listen(8086, () => console.log(`${date(now())} the museum is open`));
