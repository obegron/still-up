// SPOILERS. The story, the hints and the checks of level breakin. Play it first.
// All that the intruder left is a harmless toy: it sends to stats-collect.example, a name that can never exist.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { list } from "../../../lib/files.mjs";

const here = name => fileURLToPath(new URL(name, import.meta.url));
const PATIENT = "--retry 20 --retry-delay 1 --retry-all-errors";   // the shop needs some seconds to start
const unpack = name => gunzipSync(fs.readFileSync(here(name)));
const HEADER = "X-Metrics: tulip-1637", KEY = "7b2445a4407142d1";   // the header that opens, and what metrics.py has of it
const FIRST = 42954, THEIRS = [42939, 42941, 42942, FIRST, 42955, 42956, 42958, 42959, 44457, 46007];
const ALARMS = [FIRST, 42955, 42958, 42959, 44457, 46007];   // those that a program can know from the log

let known;
export function data() {   // whose card digits were collected, and all that was in the log
  if (known) return known;
  const orders = [...unpack("db.sql.gz").toString().matchAll(/\((\d+),\d+,'\d{4}','(2026-[^']+)'\)/g)];
  const taken = new Set(orders.filter(o => o[2] > "2026-12-19T03:40").map(o => Number(o[1])));
  return known = { orders: orders.length, taken, log: unpack("proxy.log.gz").toString().trim().split("\n") };
}

export function make(dir) {
  fs.cpSync(here("../files"), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "proxy.log"), unpack("proxy.log.gz"));
}
// The image needs the internet, so it is made before the clock moves. The database needs its time too, so both at once
export async function prepare(vm) {
  await Promise.all([vm.mustExec("docker build -q -t flowers shop"),
    vm.mustExec("sh system.sh db; for i in $(seq 120); do docker exec db pg_isready -q -h 127.0.0.1 -U postgres && exit 0; sleep 0.5; done; exit 1")
      .then(() => vm.mustExec("docker exec -i db psql -v ON_ERROR_STOP=1 -q -U postgres", { input: unpack("db.sql.gz") }))]);
}
export async function after(vm) {
  await vm.exec("docker rm -f customers");
  // What the intruder left in the running container, with its false dates
  const put = async (from, to, date, content = fs.readFileSync(here(from))) =>
    vm.mustExec(`f=$(mktemp -d)/x; base64 -d > $f; chmod 644 $f; touch -d '${date}' $f; docker cp -q $f shop:/app/${to}`, { input: content.toString("base64") });
  await put("access.log.gz", "logs/access.log", "2026-12-26 23:00:29", unpack("access.log.gz"));
  // A "picture" of eight right bytes, and then the program once more
  const spare = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from(fs.readFileSync(here("metrics.py.txt")).toString("base64"))]);
  await put("", "pictures/IMG_2231.png", "2026-12-19 03:18:40", spare);
  await put("metrics.py.txt", "plugins/metrics.py", "2025-11-07 10:06:40");
  await put("winter.py.txt", "themes/winter.py", "2026-11-18 10:00:00");
  await vm.mustExec("sleep 11; sh system.sh customers; sleep 3");
}

const psql = (vm, query) => vm.exec("docker exec -i db psql -v ON_ERROR_STOP=1 -At -U postgres", { input: `set timezone = 'UTC';\n${query}` });
const again = "If you have no copy: npx still-up reset";

// The numbers in a file of the player, one on each line
function numbers(dir, file) {
  let text; try { text = fs.readFileSync(path.join(dir, file), "utf8"); } catch { return { wrong: [`There is no file ${file} yet.`] }; }
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean), odd = lines.find(line => !/^\d+$/.test(line));
  if (odd) return { wrong: [`In ${file}, this line is not a number: ${odd.slice(0, 60)}`] };
  return { found: new Set(lines.map(Number)) };
}

// Is the shop still a shop, with everything that was in it?
async function shop(vm) {
  const wrong = [], log = (await vm.exec("docker logs customers 2>&1")).out, failed = (log.match(/ an order failed/g) ?? []).length;
  const { code, out } = await psql(vm, `select 'counts', (select count(*) from customers), (select count(*) from orders where at < '2026-12-27'), (select count(*) from flowers), (select count(*) from admins where name in ('ruth', 'tomas'));
    select 'new', customer, flower, card, count(*) from orders where at >= '2026-12-27' group by customer, flower, card;`);
  if (code) return { failed, wrong: ["The database does not answer, or one of its old tables is missing. The checks need the container db, with its user postgres."] };
  const [, customers, orders, flowers, admins] = out.match(/counts\|(\d+)\|(\d+)\|(\d+)\|(\d+)/).map(Number);
  if (customers < 1840) wrong.push(`${1840 - customers} customers are gone from the database. ${again}`);
  if (orders < data().orders) wrong.push(`${data().orders - orders} old orders are gone from the database. ${again}`);
  if (flowers < 4) wrong.push("The shop had four flowers. Now there are fewer.");
  if (admins < 2) wrong.push("Ruth and Tomas work here. Both need to be in the table admins.");
  const there = new Map([...out.matchAll(/^new\|(\d+\|\d+\|\d+)\|(\d+)$/gm)].map(m => [m[1], Number(m[2])]));
  let lost = 0;
  for (const [, ...o] of log.matchAll(/^order (\d+) (\d+) (\d+)$/gm)) { const key = o.join("|"), n = there.get(key) ?? 0; if (n) there.set(key, n - 1); else lost++; }
  if (lost) wrong.push(`${lost} customers got a "thank you" today, and their order is not in the database. ${again}`);
  const [home, hello] = await vm.web([`${PATIENT} http://127.0.0.1:8300/`, "http://127.0.0.1:8300/hello"]);
  if (home.code !== "200" || !home.body.includes("Tulips")) wrong.push("The shop does not show its flowers at port 8300.");
  else if (!home.body.includes("#f6fff6") || !home.body.includes("#a33")) wrong.push("Tomas says that the shop has lost its colours: they are from the themes summer and winter.");
  if (!hello.body.includes("second shop")) wrong.push("Tomas says that the page /hello is gone. That one is his.");
  if ((await vm.exec("docker inspect -f '{{.State.Running}}' customers")).out.trim() !== "true") wrong.push("The container customers does not run. `sh system.sh customers` starts it.");
  return { wrong, failed };
}

// No customers while we look, so that nobody meets a restart, and nothing that changes is theirs
async function alone(vm, work) {
  await vm.exec("docker exec customers touch /tmp/closed; sleep 3");
  try { return await work(); } finally { await vm.exec("docker exec customers rm -f /tmp/closed"); }
}
const tables = async vm => (await vm.exec("docker exec db pg_dump -U postgres --data-only --exclude-table=orders postgres")).out.split("\n");
const RESTART = "for c in $(docker ps -q --filter publish=8300); do docker restart -t 10 $c; done >/dev/null";

// Every way in which they came back or went on taking data. Never says which one it was
async function backAgain(vm) {
  const wrong = new Set();
  const list_ = async when => {
    const [page] = await vm.web([`${PATIENT} -H '${HEADER}' http://127.0.0.1:8300/`]);
    if (page.body.includes("@mail.example")) wrong.add(`${when}, the intruder came by, and got the names and streets of all customers, as before.`);
  };
  // For a while, there is somebody at the address to which the toy sends
  const ears = await vm.mustExec(`for n in $(docker ps -q | xargs docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' | tr ' ' '\\n' | sort -u | grep -vE '^(host|none|bridge|)$'); do
    docker run -d --rm --network $n --network-alias stats-collect.example nginx:alpine; done`);
  const heard = async () => /"POST \/c /.test((await vm.exec(ears.trim().split("\n").filter(Boolean).map(id => `docker logs ${id} 2>&1`).join("; ") || "true")).out);
  try {
    await list_("Just now"); await vm.exec("sleep 14");
    if (await heard()) wrong.add("Something still sends data about customers to a stranger, every few seconds.");
    await vm.exec(RESTART); await vm.answers(8300); await vm.exec("sleep 13");   // the shop looks for new programs every 10 s
    await list_("We started the shop again. After that");
    if (!wrong.size && await heard()) wrong.add("We started the shop again. After that, something sent data about customers to a stranger.");
  } finally { await vm.exec(`docker rm -f ${ears.trim().split("\n").join(" ")}`); }
  const old = new Set(await tables(vm));
  const [order] = await vm.web([`-d '{"customer": 7, "flower": 1, "card": "4111111111110007"}' http://127.0.0.1:8300/order`]);
  if (order.body !== "thank you") wrong.add("We ordered tulips, and the shop did not say thank you.");
  else {
    if ((await tables(vm)).some(line => !old.has(line) && /c7@mail\.example/.test(line))) wrong.add("We ordered tulips. A moment later, the name and card digits of that customer were also written down in a place where they do not belong.");
    await psql(vm, "delete from orders where id = (select max(id) from orders where customer = 7 and card = '0007');");
  }
  if ((await psql(vm, "select name from admins where name = 'support';")).out.includes("support")) wrong.add("There is somebody among the admins whom neither Ruth nor Tomas knows.");
  return [...wrong];
}

// Copies of what the intruder left: any files, also packed ones
export function evidence(dir) {
  const folder = path.join(dir, "evidence"), wrong = [], emails = new Set(); let door = false, helper = false;
  if (!fs.existsSync(folder)) return [`There is no folder evidence/ with copies of what they left. ${again}`];
  for (const name of list(folder)) {
    let bytes = fs.readFileSync(path.join(folder, name)); if (bytes[0] === 0x1f && bytes[1] === 0x8b) try { bytes = gunzipSync(bytes); } catch { continue; }
    const text = bytes.toString("latin1");
    if (text.includes(KEY)) door = true;
    if (text.includes("IMG_2231.png") && text.includes("b64decode")) helper = true;
    for (const [, id] of text.matchAll(/c(\d+)@mail\.example;\d{4}/g)) emails.add(Number(id));
  }
  if (!door || !helper) wrong.push(`In evidence/, at least one program is missing that the intruder left in the shop. ${again}`);
  if ([...data().taken].some(id => !emails.has(id))) wrong.push(`In evidence/, the data that they had collected is missing, or not complete. ${again}`);
  return wrong;
}

// A picture with a name that is a path: the same break-in again, with a toy of ours
const TOY = "still_up_check", toy = `def handle(path, headers, query):\n    if path == "/still-up-check": return "it runs"\n`;
async function breakIn(vm) {
  const names = [`../plugins/${TOY}1.py`, `..%2Fthemes%2F${TOY}2.py`, `/app/plugins/${TOY}3.py`, `x/../../plugins/${TOY}4.py`, `....//plugins/${TOY}5.py`, `../pictures/../${TOY}6.txt`, `${TOY}.png&name=../plugins/${TOY}7.py`, `../themes/${TOY}8.py%00.png`];
  const send = name => `--path-as-is --data-binary '${toy}' 'http://127.0.0.1:8300/review-picture?name=${name}'`, wrong = [];
  try {
    await vm.web([...names.map(send), "http://127.0.0.1:8300/"]); await vm.exec("sleep 12");
    const [ran] = await vm.web([`${PATIENT} http://127.0.0.1:8300/still-up-check`]);
    const files = (await vm.exec(`for c in $(docker ps -q); do docker exec $c find / -path /proc -prune -o -name '${TOY}*' -print 2>/dev/null; done; true`)).out.split("\n").filter(f => f && !f.includes("/pictures/"));
    if (ran.body.includes("it runs")) wrong.push("We played the intruder. After a few seconds, the shop ran a program of ours. It would have run any other.");
    else if (files.length) wrong.push("We played the intruder. The shop did not run our program, but we could write a file in a place where no visitor should write.");
    const pictures = ["still-up-check.png", "Still_up_check2.jpg"], got = await vm.web(pictures.flatMap(name => [`--data-binary 'a picture of tulips' 'http://127.0.0.1:8300/review-picture?name=${name}'`, `http://127.0.0.1:8300/pictures/${name}`]));
    if (got[0].body !== "thank you" || got[2].body !== "thank you" || got[1].body !== "a picture of tulips" || got[3].body !== "a picture of tulips") wrong.push("Customers cannot send pictures of their flowers any more, or do not see them afterwards. We tried a .png and a .jpg.");
  } finally { await vm.exec(`for c in $(docker ps -q); do docker exec $c find / -path /proc -prune -o \\( -name '${TOY}*' -o -name 'still-up-check.png' -o -name 'Still_up_check2.jpg' \\) -exec rm -f {} + 2>/dev/null; done; true`); }
  return wrong;
}

export const goals = [
  {
    id: "who", title: "Somebody was in the flower shop",
    message: `Not Nordlys Parcels this time. Ruth and Tomas have a flower shop in the same street, and nobody who knows about computers. Sunday 27 December, 10:04.

RUTH: Two customers called. A stranger had phoned them, who knew which flowers they had ordered, and the last four digits of their card! The payment company says that it is not them. So it is us.

TOMAS: I have not touched anything. The shop is open, and it is the week of New Year: we cannot close it. The hosting company sent us proxy.log. That is from the machine in front of our shop, and nobody but them can write to it. The first column is a number.

RUTH: Who was it? When did they come in, and how? I must tell the authority tomorrow, and they want to know exactly.`,
    expressions: { "RUTH: Two customers": "shocked", "RUTH: Who was": "worried", "TOMAS: I have not": "frustrated" },
    goal: `Find every request of the intruder in proxy.log, from their first visit to the last. Write the numbers from the first column into the file intruder.txt, one on each line. Not those of others who only knocked.

The folder shop/ has what was once put online, and system.sh how it runs. Look, but change nothing in the running shop yet: you will need its traces.`,
    hints: [
      "Most of the log is ordinary. What is ordinary here? Count the kinds of requests, without the numbers in them:  awk '{print $4, $5}' proxy.log | sed 's/[0-9][0-9]*/N/g' | sort | uniq -c | sort -n  And look at the rare ones.",
      "The seventh column is the size of the answer. The front page always has the same size. Always?",
      "One visitor tried 52 addresses, and got 404 for each. That is the usual noise of the internet, and it led to nothing. Look for somebody who got what they wanted.",
      "Take a strange request, and look at everything from the same address:  grep ' 192.0.2.77 ' proxy.log  Then take what is special in the answers they got, and look who else got one like that, on other days.",
      "There are ten, from two addresses. All of the first address, also the harmless visits of the evening before, and two of the second.",
    ],
    check({ dir }) {
      const { wrong, found } = numbers(dir, "intruder.txt"); if (wrong) return { wrong };
      const missing = THEIRS.filter(n => !found.has(n)).length, others = [...found].filter(n => !THEIRS.includes(n)).length;
      const say = [...missing ? [`${missing} requests of the intruder are not in your list.`] : [], ...others ? [`${others} of your numbers are not of the intruder.`] : []];
      return say.length ? { wrong: say } : { right: "That is all of them. They looked around on the evening of 18 December, and came in that night, at 03:12." };
    },
  },
  {
    id: "what", title: "What do they have?",
    message: `RUTH: So they were here three times, and each time they took the whole list of customers. Names, e-mail addresses, streets. I feel sick.

TOMAS: But that list has no card numbers in it. And the people who called us, they had been asked about their cards!

RUTH: Then there is more. The authority asks: whose card digits, exactly? "Everybody, perhaps" is not an answer, they say. Only what we can prove. And I do not want to frighten anybody for nothing.`,
    expressions: { "RUTH: So they": "shocked", "RUTH: Then there": "frustrated", "TOMAS: But that": "worried" },
    goal: `The intruder did not only take the list. They also began to collect something from each new order. Find it, and write the ids of all customers whose card digits they had collected by the end of 26 December into the file taken.txt, one on each line.

The database is PostgreSQL, in the container db:
  docker exec -it db psql -U postgres`,
    hints: [
      "What is different in the running shop from the folder shop/ ?  docker diff shop  lists what changed in the container since it was started. And in the database, \\d lists all tables. Does shop/app.py use all of them?",
      "There is a table that the shop's program does not know. Look into it:  select * from page_stats limit 5;  And see how it gets its lines:  \\d orders",
      "Each line has a name, an e-mail address and four digits. Names are not unique. E-mail addresses are, and the table customers has them with the id. In psql,  split_part(line, ';', 2)  gives the second part of a line.",
      "It grows with each order, also now. How many did it have by the end of 26 December? As many as orders since the first one in it:  select id, at, customer, card from orders where at > '2026-12-19 03:00' order by at limit 5;",
      "The first order in there is that of 19 December, 03:53:35. So:  docker exec db psql -At -U postgres -c \"select distinct customer from orders where at >= '2026-12-19 03:50+00' and at < '2026-12-27 00:00+00'\" > taken.txt",
    ],
    async check({ vm, dir }) {
      const { wrong, found } = numbers(dir, "taken.txt"); if (wrong) return { wrong };
      const { taken } = data(), missing = [...taken].filter(id => !found.has(id)).length, strange = [...found].filter(id => id < 1 || id > 1840).length;
      // Those who ordered today are in the same trap, so it is no mistake to have them in the list
      const today = new Set((await psql(vm, "select customer from orders where at >= '2026-12-27';")).out.split("\n").map(Number));
      const nothing = [...found].filter(id => id >= 1 && id <= 1840 && !taken.has(id) && !today.has(id)).length, say = [];
      if (missing) say.push(`${missing} customers are missing whose card digits were collected.`);
      if (strange) say.push(`${strange} of your numbers are not the id of any customer.`);
      if (nothing) say.push(`${nothing} customers are in your list of whom nobody can prove that.`);
      return say.length ? { wrong: say } : { right: `${taken.size} customers. Ruth can tell the authority exactly, and call the right ones.` };
    },
  },
  {
    id: "out", title: "Throw them out",
    message: `RUTH: And it goes on? Now, while we talk? Every order?

TOMAS: Then we close!

RUTH: On the last Sunday of the year? We have rent to pay. No. You throw them out, and the shop stays open. But listen, the police called too. They want to have what these people left here. All of it, so do not simply delete things.

TOMAS: And please, really out. My cousin had this. They cleaned everything, and on the next day it was all back.`,
    expressions: { "RUTH: And it": "shocked", "RUTH: On the last": "frustrated", "TOMAS: Then we": "shocked", "TOMAS: And please": "worried" },
    goal: `First, put copies of the programs that the intruder left, and of the data that they collected, into the folder evidence/, as ordinary files, also packed with tar or gzip if you like.

Then remove every way in which they still get data, or come back. There is more than one. It must stay so when the shop is started again.

The customers go on ordering at http://localhost:8300. No order may be lost, and what Tomas made stays: the page /hello and the colours of the themes. How they got in at first is the next task.`,
    hints: [
      "Begin with the copies. docker cp shop:/app evidence/shop  copies the whole folder of the running shop, and  docker exec db psql -U postgres -c 'select * from page_stats' > evidence/page_stats.txt  a table. Then compare:  diff -r shop evidence/shop",
      "Four files differ. Read each, also the one that looks like an old one of Tomas: what does it do when the other is gone? File dates can be set to anything.",
      "A program that has started goes on when its file is deleted. A new container from the clean folder has neither the files nor the program:  sh system.sh shop",
      "The database is not in that container, so nothing there is cleaned yet. A trigger is a program in the database that runs at each change. \\d orders  shows those of the table, and  \\sf count_page  what it does. All that it does.",
      "In psql:  drop trigger count_page on orders; drop function count_page(); drop table page_stats; delete from admins where name = 'support';  In this order: as long as the trigger is there, the admin comes back with the next order.",
    ],
    async check({ vm, dir }) {
      const state = await shop(vm), wrong = [...evidence(dir), ...state.wrong];
      if (wrong.length) return { ...state, wrong };
      const back = await alone(vm, () => backAgain(vm));
      return back.length ? { wrong: back, failed: state.failed } : { right: "We knocked at every door they had, started the shop again, and ordered tulips. Nobody is there any more.", failed: state.failed };
    },
  },
  {
    id: "hole", title: "And the way they came in?",
    message: `TOMAS: Is it over? Can I tell my mother?

RUTH: Wait. They came in once, without any password. What hinders them to do the same tonight?

TOMAS: Nothing, I suppose. But customers love to send us pictures of their flowers. That must stay!`,
    expressions: { "RUTH: Wait.": "worried", "TOMAS: Is it over": "worried" },
    goal: `Close the hole through which they came in, in the folder shop/, and put the repaired shop online. We will play the intruder, and not only with the exact words that they used.

Customers must still be able to send pictures and see them, at least with names such as tulips-1.png and Roses_2.jpg.`,
    hints: [
      "The request at 03:12:09 on 19 December is the one. What did it send, and what did the shop do with the name?  grep -n review-picture shop/app.py",
      "The name comes from the visitor, and it can be a path. ../plugins/ leads from the folder of pictures into that of the programs, and the shop runs whatever is there.",
      "Do not look for bad names: there are always more ways to write them than you know. Say what a good name is, and refuse all others.",
      "In shop/app.py, with  import re  at the top, right after the line that reads the name:  if not re.fullmatch(r\"[A-Za-z0-9][A-Za-z0-9_-]*\\.(png|jpe?g)\", name): return self.answer(\"not a picture\", 400)  And then:  sh system.sh shop",
    ],
    async check({ vm, dir }) {
      const state = await shop(vm), wrong = [...evidence(dir), ...state.wrong];
      if (wrong.length) return { ...state, wrong };
      const said = await alone(vm, async () => { const hole = await breakIn(vm); return hole.length ? hole : backAgain(vm); });
      return said.length ? { wrong: said, failed: state.failed } : { right: "We tried the old trick, and seven more like it. The shop took our two pictures of tulips, and nothing else.", failed: state.failed };
    },
  },
  {
    id: "watch", title: "Eight days",
    message: `RUTH: I have looked at the calendar. From the night they came until the call this morning, that was eight days. Eight days, and none of us knew.

TOMAS: I looked at that log. There are almost seven thousand lines in it! Nobody reads that.

RUTH: Nobody has to. Write something that reads it for us, and rings my telephone at night. But only when it is worth it. After three false alarms, I put it under my pillow.`,
    expressions: { "RUTH: I have looked": "worried", "TOMAS: I looked": "frustrated" },
    goal: `Write watch.sh, which reads a log like proxy.log and tells whether somebody is breaking in, or takes our data:
  sh watch.sh proxy.log; echo "exit code $?"

It prints the suspicious lines just as they are in the log, and ends with an exit code that is not 0. When there are none, it prints nothing and ends with 0.

It would have told us in the first night. It would also find the next one, who has another address, another browser and other names. And it stays quiet for ordinary customers, and for those who only knock and get a 404. It runs in the machine, which has sh, awk and grep.`,
    hints: [
      "What was different in the lines of the intruder, apart from address and browser? There are two kinds: what they sent, and what they got.",
      "The name of a picture is a plain name. Each upload whose name is something else is worth a call, also when it writes the / as %2F.",
      "The front page has 210 bytes, and no page of the shop is much larger. Only pictures are. So a large answer to anything else is worth a call.",
      "awk can do both. $5 is the address with a \" at its end, $6 the code, $7 the size. For the sizes:  awk '$5 !~ /^\\/pictures\\// && $7 > 20000 { print; bad = 1 } END { exit bad }' \"$1\"",
      "And before that, in the same awk program:  $5 ~ /^\\/review-picture/ && $5 !~ /^\\/review-picture\\?name=[A-Za-z0-9_-]+\\.(png|jpe?g)\"$/ { print; bad = 1; next }",
    ],
    async check({ vm, dir }) {
      if (!fs.existsSync(path.join(dir, "watch.sh"))) return { wrong: ["There is no file watch.sh yet."] };
      const { log } = data(), of = line => Number(line.split(" ")[0]), wrong = [];
      const run = async lines => {
        const { code, out, err } = await vm.exec("f=$(mktemp); cat > $f; timeout 60 sh watch.sh $f; e=$?; rm -f $f; exit $e", { input: `${lines.join("\n")}\n` });
        return { code, err, quiet: !out.trim(), numbers: new Set([...out.matchAll(/(?<!\d)(\d{5}) (?=20\d\d-\d\d-\d\dT)/g)].map(m => Number(m[1]))) };
      };
      const quiet = await run(log.filter(line => of(line) < 42939));
      if (!quiet.quiet || quiet.code) return { wrong: [`We gave it the log of four ordinary days, before the break-in. ${quiet.quiet ? `It ended with exit code ${quiet.code}.` : "It rang the telephone."}${quiet.err ? ` It said: ${quiet.err.trim().split("\n").at(-1).slice(0, 150)}` : ""}`] };
      const night = await run(log.filter(line => of(line) <= FIRST));
      if (!night.numbers.has(FIRST)) return { wrong: ["We gave it the log as it was in the first night, at 03:13. It did not print the line of the break-in."] };
      if (!night.code) wrong.push("In the first night, it found the break-in, and ended with exit code 0, as if all was well.");
      const all = await run(log), missed = ALARMS.filter(n => !all.numbers.has(n)).length, false_ = [...all.numbers].filter(n => !THEIRS.includes(n)).length;
      if (missed) wrong.push(`We gave it the whole log. ${missed} times, the intruder took data or changed the shop, and it said nothing.`);
      if (false_) wrong.push(`We gave it the whole log. It rang ${false_} times for people who did nothing.`);
      // Somebody else, in another way
      const line = (n, what) => `${50000 + n} 2027-01-0${n}T01:0${n}:00Z 203.0.113.${n} ${what} "Mozilla/5.0 (iPhone)"`;
      const next = [line(1, '"GET /" 200 210'), line(2, '"POST /review-picture?name=tulips-1.jpg" 200 9'), line(3, '"POST /review-picture?name=..%2Fthemes%2Fautumn.py" 200 9'), line(4, '"GET /pictures/tulips-1.jpg" 200 91820'), line(5, '"GET /hello" 200 48211'), line(6, '"POST /order" 200 9'), line(7, '"GET /.env" 404 9')];
      const later = await run(next), wanted = [50003, 50005];
      if (wanted.some(n => !later.numbers.has(n))) wrong.push("In January, somebody else came, in much the same way, from another address. It did not see everything that they did.");
      if ([...later.numbers].some(n => !wanted.includes(n))) wrong.push("In January, it rang for a customer or for somebody who only knocked.");
      return wrong.length ? { wrong } : { right: "It would have called at 03:13 in the first night, one minute before they took the list. And in four ordinary days, not once." };
    },
  },
];

export const end = `RUTH: Thank you. I shall write to the customers myself, tonight. Something honest, and short, without words that my mother does not know.

What happened: the shop took the name of a customer's picture as it came. One "picture" was called ../plugins/metrics.py, and landed in the folder whose programs the shop runs by itself. From then on, one secret header was enough to get all customers, and the shop itself sent the newest orders to a stranger. A changed theme, with a spare copy hidden in a picture, put the program back whenever it was gone. In the database, a trigger wrote down each order, and made a new admin. And the shop's own log had been replaced by one without the bad lines: only the log that they could not reach told the truth.

To take with you: never trust a name that comes from outside. Do not run what visitors can write. Copy first, then clean, and look in every place where something can start by itself, the database too. Better than cleaning is to build again from what you know is good. And keep a copy of your logs where the shop cannot reach it.

Two things that no check can see. The shop still talks to its database as the highest user, with the password "shop": give it a user of its own, who can only read flowers and add orders, and the next hole is a small one. And if you like, write Ruth's letter: at most 120 words, honest, and with what the customers should do now.`;
export const endExpressions = { "RUTH: Thank you": "happy" };
