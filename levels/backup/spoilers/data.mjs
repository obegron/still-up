// SPOILERS for level backup. Makes the customers and orders, the backups and the drivers' lists. Same result each time.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const DAY = 864e5, FIRST = Date.UTC(2026, 7, 3), LAST_GOOD = Date.UTC(2026, 8, 8, 2), DELETED = Date.UTC(2026, 8, 15, 14);
const F = "Anna Ola Kari Nils Ida Lars Eva Per Mona Jon Siri Erik Tuva Odd Liv Geir Maja Tor Una Finn".split(" ");
const N = "Berg Dahl Lie Moen Haug Strand Vik Lund Bakke Holm Eide Sand Nes Foss Hagen Ruud".split(" ");
const time = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ") + "+00";

export function data() {
  let s = 20260915; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, pick = a => a[Math.floor(r() * a.length)];
  const customers = Array.from({ length: 270 }, (_, i) => ({ id: i + 1, name: `${pick(F)} ${pick(N)}`, street: `${pick(N)}veien ${1 + Math.floor(r() * 98)}` }));
  const orders = [];
  for (let day = FIRST; day < DELETED; day += DAY) {
    const weekend = [0, 6].includes(new Date(day).getUTCDay()), times = new Set();
    while (times.size < (weekend ? 12 : 42)) times.add(day + Math.floor(r() * 86400) * 1000);
    for (const made of [...times].sort()) if (made < DELETED) {
      // Customers 241 to 270 are new since the last good backup
      const known = made < LAST_GOOD ? 240 : 270;
      orders.push({ number: Number(time(made).slice(2, 19).replace(/\D/g, "")), customer: 1 + Math.floor(r() * known), kilos: (0.5 + Math.floor(r() * 59) / 2).toFixed(1), made: time(made), ms: made });
    }
  }
  return { customers, orders, old: orders.filter(o => o.ms < LAST_GOOD), late: orders.filter(o => o.ms >= LAST_GOOD) };
}
const customerLine = c => `${c.id}\t${c.name}\t${c.street}\n`, orderLine = o => `${o.number}\t${o.customer}\t${o.kilos}\t${o.made}\n`;

// What pg_dump wrote on 8 September at 02:00
function dump() {
  const { customers, old } = data(), text = fs.readFileSync(fileURLToPath(new URL("dump.sql", import.meta.url)), "utf8");
  return text.replace("{customers}\n", customers.slice(0, 240).map(customerLine).join("")).replace("{orders}\n", old.map(orderLine).join(""));
}
export function writeFiles(dir) {
  const { customers, late, old } = data(), log = [];
  fs.mkdirSync(path.join(dir, "backups"), { recursive: true }); fs.mkdirSync(path.join(dir, "drivers"), { recursive: true });
  for (let day = 8; day <= 15; day++) {
    const date = `2026-09-${String(day).padStart(2, "0")}`, file = path.join(dir, `backups/shop-${date}.sql.gz`);
    fs.writeFileSync(file, gzipSync(day === 8 ? dump() : ""));
    const at = new Date(`${date}T02:00:07Z`); fs.utimesSync(file, at, at);
    // The drivers have the orders of each day on their lists, also those before 02:00
    const list = [...old, ...late].filter(o => o.made.startsWith(date)).map(o => { const c = customers[o.customer - 1]; return `${o.number},${o.made},${c.name},${c.street},${o.kilos},${o.customer}\n`; });
    fs.writeFileSync(path.join(dir, `drivers/${date}.csv`), `number,made,name,street,kilos,customer\n${list.join("")}`);
  }
  for (let day = Date.UTC(2026, 7, 16); day < DELETED; day += DAY) log.push(`${time(day).slice(0, 10)} backup OK\n`);
  fs.writeFileSync(path.join(dir, "backup.log"), log.join(""));
}
// The database a moment before the level begins. Then somebody deletes all orders.
export function sql() {
  const { customers, orders } = data();
  return `create role shop login password 'not-a-secret'; create role backup login password 'not-a-secret';
create table customers (id int primary key, name text not null, street text not null);
create table orders (number bigint primary key, customer int not null references customers, kilos numeric(4,1) not null, made timestamptz not null);
create table payments (number bigint primary key, kroner int not null);
alter table customers owner to shop; alter table orders owner to shop; alter table payments owner to shop;
grant select on customers, orders to backup;
copy customers from stdin;
${customers.map(customerLine).join("")}\\.
copy orders from stdin;
${orders.map(orderLine).join("")}\\.
insert into payments select number, 49 + 12 * ceil(kilos) from orders where made > '2026-09-08 09:00+00';
delete from orders;
`;
}
