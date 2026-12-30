// SPOILERS. The story, the hints and the checks of level backup. Play it first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { elsewhen } from "../../../lib/elsewhen.mjs";
import { data, sql, writeFiles } from "./data.mjs";

export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  writeFiles(dir);
}
export async function after(vm) {
  await vm.exec("docker rm -f shop");   // no orders until the tables are filled
  await vm.mustExec("docker exec -i db psql -v ON_ERROR_STOP=1 -q -U postgres shop", { input: sql() });
  await vm.mustExec("sh system.sh shop; sleep 6");   // with an empty log, and its first orders
}

const psql = (vm, query, db = "shop") => vm.exec(`docker exec -i db psql -v ON_ERROR_STOP=1 -At -U postgres ${db}`, { input: `set timezone = 'UTC';\n${query}` });
const rows = o => `${o.number}|${o.customer}|${o.kilos}|${o.made}`;

// What is in the database, against what should be. Which old orders must be there depends on the goal
async function look(vm, wanted) {
  const all = data(), wrong = [], log = (await vm.exec("docker logs shop 2>&1")).out;
  const { code, out } = await psql(vm, "select 'o', number, customer, kilos, made from orders; select 'c', id, name, street from customers; select 'p', number from payments;");
  const failed = (log.match(/ failed:/g) ?? []).length;
  if (code) return { failed, wrong: ["The database does not answer, or one of its tables is missing."] };
  const lines = out.split("\n"), of = kind => new Set(lines.filter(line => line.startsWith(`${kind}|`)).map(line => line.slice(2)));
  const orders = of("o"), customers = of("c"), payments = of("p"), numbers = new Set([...orders].map(line => line.split("|")[0]));
  const gone = wanted(all).filter(o => !numbers.has(String(o.number))).length, other = wanted(all).filter(o => numbers.has(String(o.number)) && !orders.has(rows(o))).length;
  const today = [...log.matchAll(/^order (\d+)$/gm)].map(m => m[1]), lost = today.filter(n => !numbers.has(n)).length;
  const people = all.customers.filter(c => !customers.has(`${c.id}|${c.name}|${c.street}`)).length;
  const paid = all.late.filter(o => o.ms > Date.UTC(2026, 8, 8, 9)).filter(o => !payments.has(String(o.number))).length + today.filter(n => !payments.has(n)).length;
  const invented = [...numbers].filter(n => !today.includes(n) && !all.orders.some(o => String(o.number) === n) && Number(n) < 260915140000).length;
  if (gone) wrong.push(`${gone} orders are still missing.`);
  if (other) wrong.push(`${other} orders are there, but not as they were: another customer, weight or time.`);
  if (invented) wrong.push(`${invented} orders are there that nobody has ever made.`);
  const again = "If you have no copy of them: npx still-up reset";
  if (lost) wrong.push(`${lost} orders that came in after the accident are gone. ${again}`);
  if (people) wrong.push(`${people} customers are gone, or changed. ${again}`);
  if (paid) wrong.push(`${paid} payments are gone. ${again}`);
  if ((await vm.exec("docker inspect -f '{{.State.Running}}' shop")).out.trim() !== "true") wrong.push("The container shop does not run, so nobody can order. `sh system.sh shop` starts it.");
  else if (/ failed:.*\s*$/.test(log.trim().split("\n").at(-1))) wrong.push("New orders fail. Look at docker logs shop.");
  return { wrong, failed };
}

export const goals = [
  {
    id: "old", title: "I only wanted to delete one",
    message: `Tuesday 15 September, 14:02. Maja stands beside your desk and is very pale.

MAJA: I only wanted to delete my test order. I wrote "delete from orders", and I pressed Enter too early. In the real database. They are gone. All of them.

INGRID: The website still works, new orders come in. But the drivers ask what is in their vans!

JONAS, on the phone: Keep calm. We have a backup of every night. I wrote it myself, and look at backup.log: "OK", thirty times. Take the one of last night, and everything is as before.`,
    expressions: { "INGRID: The website still": "shocked", "JONAS, on the phone: Keep": "proud", "MAJA: I only wanted": "shocked" },
    goal: `Bring back the orders that are in the backups. New ones come in all the time, together with customers and payments: do not lose any of those.

The backups are in backups/. The database is PostgreSQL, in the container db:
  docker exec -it db psql -U postgres shop

In there, \\d lists the tables, \\d orders describes one, and \\q leaves. The newest orders:
  select * from orders order by made desc limit 5;`,
    hints: [
      "Before you use a backup, look at it:  ls -l backups  And into it:  gunzip -c backups/FILE | head -n 50",
      "They say OK every night, but they are not all the same size. How much does an empty file weigh when it is packed?",
      "A dump is a list of SQL commands, so psql can run it:  gunzip -c backups/FILE | docker exec -i db psql -U postgres shop  What is there already gives an error and stays as it is. Read the file first: does it delete anything?",
      "The good one is of 8 September. Do not delete the tables before: the customers and payments of the last week are only in there. You can try it in a second database first:  docker exec db createdb -U postgres try",
    ],
    async check({ vm }) {
      const { wrong, failed } = await look(vm, all => all.old);
      return wrong.length ? { wrong, failed } : { right: `${data().old.length} orders are back, up to the night of 8 September. And nothing that came later is lost.`, failed };
    },
  },
  {
    id: "week", title: "And the last week?",
    message: `INGRID: I see orders again! But... none from Wednesday, or Friday. The last old one is from the 8th, in the night. Where is the last week?

JONAS: That cannot be. OK means OK!

MAJA: It is not in any backup. I looked into all of them. I am so sorry.

INGRID: Wait. The drivers have lists. Each van gets the orders of the day on a tablet, with everything that they need to know. Do we have those somewhere?`,
    expressions: { "INGRID: I see orders": "worried", "JONAS: That cannot": "shocked", "MAJA: It is not in": "worried" },
    goal: `Bring back the orders from 8 September, 02:00, until the accident today. The lists are in drivers/, one file for each day.

What is in the database now must stay.`,
    hints: [
      "Compare the columns:  head -n 3 drivers/2026-09-09.csv  and  \\d orders  in psql. The lists know more than the table, and in another order.",
      "The list of 8 September also has orders from before 02:00. Those are in the table already, and a number can be there only once.",
      "A table for the lists makes it easy. In psql:  create table lists (number bigint, made timestamptz, name text, street text, kilos numeric, customer int);",
      "Files go in like this:  for f in drivers/*.csv; do docker exec -i db psql -U postgres shop -c 'copy lists from stdin csv header' < $f; done",
      "And from there:  insert into orders (number, customer, kilos, made) select number, customer, kilos, made from lists on conflict do nothing;  Then the helper can go:  drop table lists;",
    ],
    async check({ vm }) {
      const { wrong, failed } = await look(vm, all => all.orders);
      return wrong.length ? { wrong, failed } : { right: `All ${data().orders.length} orders are back. Every parcel has an owner again.`, failed };
    },
  },
  {
    id: "real", title: "OK, thirty times",
    message: `INGRID: You two are heroes. Maja, breathe.

MAJA: We were lucky. The good backup was the oldest one. Tonight at two, the script would have deleted it.

JONAS: I do not understand it. It says OK. I never saw an error!`,
    expressions: { "INGRID: You two": "happy", "JONAS: I do not understand": "worried", "MAJA: We were lucky": "happy" },
    goal: `Repair backup.sh, so that Nordlys Parcels has a real backup every night: of everything in the database, as before in backups/shop-DATE.sql.gz.

And when it goes wrong, for whatever reason: no "OK" in backup.log, an exit code that is not 0, and the last good backups must stay, however many bad nights follow.

  sh backup.sh; echo "exit code $?"`,
    hints: [
      "Jonas never saw an error, because the script throws them away. Which part does that? Take it out and run the script.",
      "Something in the database is newer than the backup's permissions. The user backup may not read it. In psql:  grant select on payments to backup;  Or, also for tables that come later:  grant pg_read_all_data to backup;",
      "In  a | b  the exit code $? is that of b. So whose result does the script look at?  set -o pipefail  at its beginning changes that. Or do without the pipe, in two steps.",
      "Write to another name first, such as backups/new.gz, and give it the real name only when all went well. A bad night then leaves nothing behind.",
      "The last line deletes old files on every night, good or bad. When may an old one go? After a good new one. On a bad night, the script should end before that line:  exit 1",
    ],
    async check({ vm, dir }) {
      const state = await look(vm, all => all.orders);
      if (state.wrong.length) return state;
      const wrong = [], backups = path.join(dir, "backups"), list = () => fs.existsSync(backups) ? fs.readdirSync(backups) : [];
      const oks = () => { try { return (fs.readFileSync(path.join(dir, "backup.log"), "utf8").match(/\bOK\b/g) ?? []).length; } catch { return 0; } };
      const run = () => vm.exec("cd / && timeout 100 sh /mnt/host/backup.sh");   // as cron does it
      const after = "docker start db; until docker exec db pg_isready -q -h 127.0.0.1 -U postgres; do sleep 0.3; done; docker exec db dropdb --if-exists -U postgres still_up_check";
      await elsewhen({ vm, dir, sleeps: "shop", after }, async at => {
        // A good night
        await at("2026-09-16 02:00:00"); const before = oks(), night = await run(), file = "shop-2026-09-16.sql.gz";
        const count = "select (select count(*) from customers), (select count(*) from orders), (select count(*) from payments);";
        const said = (night.err + night.out).trim().split("\n").at(-1).slice(0, 150);
        if (!list().includes(file)) return wrong.push(`Next night at two, there was no backups/${file}.${said ? ` The script said: ${said}` : ""}`);
        await vm.exec("docker exec db createdb -U postgres still_up_check");
        await vm.exec(`gunzip -c backups/${file} | docker exec -i db psql -q -U postgres still_up_check`);
        const real = (await psql(vm, count)).out, copy = await psql(vm, count, "still_up_check");
        if (copy.code || copy.out !== real) return wrong.push(`Next night at two, there was a new backup. We restored it into an empty database, and not everything was there.${said ? ` The script said: ${said}` : ""}`);
        if (night.code) wrong.push(`The backup of a good night was good, but the script ended with exit code ${night.code}.`);
        if (oks() <= before) wrong.push("After a good night, there was no OK in backup.log.");
        // And then nine bad ones: the database does not answer
        await vm.mustExec("docker stop db");
        const good = oks(); let quiet = false;
        for (let day = 17; day <= 25; day++) { await at(`2026-09-${day} 02:00:00`); if (!(await run()).code) quiet = true; }
        if (oks() > good) wrong.push("On the nights after, the database did not answer. backup.log said OK.");
        if (quiet) wrong.push("On the nights after, the database did not answer. The script ended with exit code 0, as if all was well.");
        if (!list().includes(file)) wrong.push("After nine such nights, the last good backup was deleted.");
      });
      return { failed: state.failed, ...wrong.length ? { wrong } : { right: "We restored the backup of the next night, and everything was there. Then came nine bad nights: the script said so every time, and kept the good one." } };
    },
  },
];

export const end = `MAJA: I have made myself a sign for my screen: "begin" first, then "delete". Then I can still say "rollback".

What happened: on 8 September, a new version brought a new table, for payments. The user of the backup may not read it, so pg_dump gave up at once, every night. The script threw the error away, and then looked at the exit code of gzip, which had packed nothing, without any problem. And each night, one of the good files was deleted.

To take with you: a backup is only what somebody has restored. Try it regularly, by a script and by hand. Never throw errors away. Look at the size. Delete old backups only when there is a good new one. And data is often in more places than you think: before you give up, ask who else has a copy.`;
