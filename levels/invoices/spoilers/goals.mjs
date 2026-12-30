// SPOILERS. The story, the hints and the checks of level invoices. Play it first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { elsewhen } from "../../../lib/elsewhen.mjs";

const CUSTOMERS = ["Berg Books", "Fjell Coffee", "Lund Bikes", "Nilsen Garden", "Strand Toys", "Vik Shoes"], PRICE = 89;
const days = (month, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `2026-${month}-${String(from + i).padStart(2, "0")}`);
const LOST = days("06", 1, 8), BEFORE = days("05", 25, 31);
// The orders of a day, always the same ones for the same day
export function orders(day) {
  const n = Number(day.slice(5, 7)) * 31 + Number(day.slice(8));
  return Array.from({ length: 9 }, (_, i) => { const parcels = (n * (i + 3)) % 5 + 1; return `${CUSTOMERS[(n + i * i) % 6]};${parcels};${parcels * PRICE}\n`; }).join("");
}
export function invoices(day) {
  const sum = new Map(); for (const line of orders(day).trim().split("\n")) { const [name, , kroner] = line.split(";"); sum.set(name, (sum.get(name) ?? 0) + Number(kroner)); }
  return [...sum].map(([name, kroner]) => `${name};${kroner}`).sort();
}
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  for (const name of ["orders", "invoices"]) fs.mkdirSync(path.join(dir, "jobs", name), { recursive: true });
  for (const day of [...BEFORE, ...LOST]) fs.writeFileSync(path.join(dir, `jobs/orders/${day}.csv`), orders(day));
  for (const day of BEFORE) fs.writeFileSync(path.join(dir, `jobs/invoices/${day}.csv`), `${invoices(day).join("\n")}\n`);
}

const file = (dir, day) => path.join(dir, `jobs/invoices/${day}.csv`);
const right = (dir, day) => { try { return fs.readFileSync(file(dir, day), "utf8").trim().split("\n").map(line => line.trim()).sort().join() === invoices(day).join(); } catch { return false; } };
export function missing(dir) {
  const none = LOST.filter(day => !fs.existsSync(file(dir, day))), odd = [...BEFORE, ...LOST].filter(day => fs.existsSync(file(dir, day)) && !right(dir, day)), old = BEFORE.filter(day => !fs.existsSync(file(dir, day)));
  return [...none.length ? [`There are no invoices for ${none.length === 1 ? none[0] : `${none.length} days, the first is ${none[0]}`}.`] : [],
    ...odd.length ? [`The invoices of ${odd.join(", ")} do not fit the orders of that day.`] : [], ...old.length ? [`The old invoices of ${old.join(", ")} are gone. This brings them back: npx still-up reset`] : []];
}

export const goals = [
  {
    id: "days", title: "Eight days without money",
    message: `Tuesday 9 June, 09:05.

INGRID: The bank called. They ask why no customer has paid us since May. So I asked the customers, and they say: you never sent us an invoice!

MAJA: But that goes by itself. Every night at two, a job writes the invoices of the day before. I put it on this new machine on the first of June, and I tried it. It worked!

INGRID: It has not written a single one in June.`,
    expressions: { "INGRID: The bank called": "worried", "INGRID: It has not": "frustrated", "MAJA: But that goes": "proud" },
    goal: `First the money: write the missing invoices, for each day from 1 to 8 June. The orders are all there, in jobs/orders, and the invoices belong in jobs/invoices. The program jobs/invoices.sh says at its top how to use it.

Why it does not run by itself is the next task.`,
    hints: [
      "Try it for one day, as its first lines say. In which folder must you be, so that it finds the orders?",
      "cd jobs; sh invoices.sh 2026-06-01; cat invoices/2026-06-01.csv",
      "For all eight:  cd jobs; for d in 1 2 3 4 5 6 7 8; do sh invoices.sh 2026-06-0$d; done",
    ],
    check({ dir }) {
      const wrong = missing(dir);
      return wrong.length ? { wrong } : { right: "Eight days, and every customer has the right sum." };
    },
  },
  {
    id: "night", title: "Two o'clock in the night",
    message: `INGRID: Thank you! They go out today.

MAJA: You see? It works! When I start it, it always works. It just does not do it at night.

INGRID: And who starts it tonight?

MAJA: ... I set my alarm to two?`,
    expressions: { "INGRID: Thank you!": "happy", "INGRID: And who starts": "frustrated", "MAJA: You see": "proud", "MAJA: ... I set": "worried" },
    goal: `Repair it so that the container night writes the invoices by itself, each night at two, and only then. Its clock shows the time of the machine (date).

We will turn the clock to the next night, and look. jobs/ is /jobs in the container. After a change in the file crontab:  sh system.sh`,
    hints: [
      "What does the job say when it fails? Nobody knows: >/dev/null 2>&1 in the crontab throws all its words away. Let it write them into a file instead:  >>/jobs/night.log 2>&1",
      "You do not have to wait until two. With  * * * * *  in the crontab, it runs every minute. Then read jobs/night.log. And do not forget to put the two back at the end.",
      "\"Permission denied\": by hand you say  sh invoices.sh , and then sh reads the file. The crontab starts the file itself, and for that it must be executable:  chmod +x jobs/invoices.sh  Or write sh in front of it there, too.",
      "And then it says something else. By hand, you are in the folder jobs. Where is a job that nobody started? Put  pwd  into the script, and see.",
      "The line for the crontab:  0 2 * * * cd /jobs && sh invoices.sh >>/jobs/night.log 2>&1  Then  sh system.sh",
    ],
    async check({ vm, dir }) {
      const lost = missing(dir); if (lost.length) return { wrong: lost };
      if ((await vm.exec("docker inspect -f '{{.State.Running}}' night")).out.trim() !== "true") return { wrong: ["The container night does not run. `sh system.sh` starts it."] };
      const wrong = [];
      await elsewhen({ vm, dir, sleeps: "", after: "docker restart -t 1 night" }, async at => {
        // crond looks at the clock at each full minute, so it must have started before that. A slow computer needs longer for it
        const pass = async (day, hour, wanted) => {
          for (const seconds of [48, 30, "00"]) {
            await at(`${day} ${String(hour - 1).padStart(2, "0")}:59:${seconds}`); await vm.mustExec("docker restart -t 1 night");
            if ((await vm.mustExec("date +%M")).trim() === "59") break;
          }
          // Until the minute is over, and then until the file is there, or it is clear that it will not come
          await vm.exec(`while [ $(date +%M) = 59 ]; do sleep 0.5; done; for i in $(seq ${wanted ? 25 : 8}); do [ -s jobs/invoices/${wanted ?? LOST.at(-1)}.csv ] && break; sleep 1; done; sleep 1`);
        };
        fs.rmSync(file(dir, LOST.at(-1)));
        await pass("2026-06-09", 14);
        if (fs.existsSync(file(dir, LOST.at(-1)))) wrong.push("We turned the clock to two in the afternoon, and the job ran. It should run at two in the night, and only then.");
        fs.writeFileSync(path.join(dir, "jobs/orders/2026-06-09.csv"), orders("2026-06-09"));
        await pass("2026-06-10", 2, "2026-06-09");
        if (!fs.existsSync(file(dir, "2026-06-09"))) wrong.push("We turned the clock to two in the night. Nothing happened: there are no invoices for 9 June.");
        else if (!right(dir, "2026-06-09")) wrong.push("At two in the night, the job wrote something, but the invoices of 9 June do not fit the orders of that day.");
      });
      return wrong.length ? { wrong } : { right: "Wednesday 10 June, two o'clock. It is dark, everybody sleeps, and the invoices of 9 June are there." };
    },
  },
];

export const end = `INGRID: The first customer has paid! Two parcels of books. I nearly cried.

What happened: by hand, the job had everything that it needed: you, your folder, and a shell that reads the file. At night it had none of that. First the file was not allowed to run, and behind that waited the next one: it looked for the orders in the wrong folder. And since all its words went to /dev/null, it failed for eight nights, and told nobody.

To take with you: a job that runs by itself does not run as you do. It has another folder, often another user and other settings, so say everything in the job, with whole paths. Try it the way it will run, not by hand. Never throw away what it says. And ask once whether the thing that it makes is there: that is worth more than the question whether it ran.`;
export const endExpressions = { "INGRID: The first customer": "happy" };
