// SPOILERS. The story, the hints and the checks of level museum. Play it first.
import fs from "node:fs";
import path from "node:path";

const sleep = ms => new Promise(done => setTimeout(done, ms)), seconds = text => Date.parse(`${text.replace(" ", "T")}Z`) / 1000, date = s => new Date(s * 1000).toISOString().slice(0, 19).replace("T", " ");
const LAST = 2 ** 31 - 1, WEB = "http://127.0.0.1:8086";
// name, made, opened
const EXHIBITS = [["Walnut 1", "1958-11-20", "1994-06-01"], ["Kolibri 4", "1962-05-01", "1994-06-01"], ["Pocket Owl", "1979-03-14", "1996-04-02"], ["Fridge 88", "1988-08-08", "2001-09-15"],
  ["The Beige One", "1994-02-11", "2011-05-07"], ["Toaster with Modem", "1999-12-31", "2020-10-10"], ["Telephone with Real Buttons", "2006-06-06", "2038-03-01"]];
const sql = async (vm, text) => (await vm.mustExec("docker exec -i db psql -qAtU postgres museum", { input: text })).trim().split("\n").filter(Boolean).map(line => line.split("|"));
const web = async (vm, method, page) => (await vm.exec(`curl -s -m 20 -X ${method} '${WEB}${page.replace(/ /g, "%20")}'`)).out.trim();
const hours = (from, to) => Math.ceil((to - from) / 3600) * 2;

// The night until now. Cars that are gone again: [car, in, out]
export const GONE = [["KX 4086", "2038-01-18 21:40:10", "2038-01-18 23:05:30"], ["BB 1994", "2038-01-19 00:12:40", "2038-01-19 02:20:05"],
  ["OK 2000", "2038-01-19 01:02:10", "2038-01-19 03:31:20"], ["RS 0232", "2038-01-19 02:50:00", "2038-01-19 03:36:00"], ["KB 0640", "2038-01-18 23:58:30", "2038-01-19 03:44:10"], ["HD 1440", "2038-01-19 02:15:00", "2038-01-19 03:52:30"]];
const HERE = ["TV 1982", "2038-01-19 02:44:00"], TICKETS = ["2038-01-18 20:10:00", "2038-01-18 22:31:00", "2038-01-19 00:35:00", "2038-01-19 01:27:00", "2038-01-19 02:58:00"];
export async function after(vm) {
  const stored = text => seconds(text) | 0;
  await sql(vm, `insert into exhibits values ${EXHIBITS.map(([name, made, opened]) => `('${name}', ${stored(`${made} 00:00:00`)}, ${stored(`${opened} 00:00:00`)})`)};`);
  const events = [...GONE.flatMap(([car, came, went]) => [[came, `/gate/in?car=${car}`], [went, `/gate/out?car=${car}`]]), [HERE[1], `/gate/in?car=${HERE[0]}`], ...TICKETS.map((at, i) => [at, `/sell?kind=${i % 2 ? "child" : "adult"}`]), ["2038-01-19 03:33:00", "/sell?kind=adult"]];
  for (const [at, page] of events.sort(([a], [b]) => a < b ? -1 : 1)) {
    if (at > "2038-01-19 03:14" && (await sql(vm, "select 1 from gate where car like 'CLUB%' limit 1")).length === 0) await club(vm);
    await vm.clock(at); await web(vm, "POST", page);
  }
  await vm.clock("2038-01-19 04:05:00");
}
// The club for old cars arrives, one each second, just when it happens
async function club(vm) {
  await vm.clock("2038-01-19 03:14:01");
  await vm.mustExec(`i=0; while [ $(date +%s) -le ${LAST + 5} ]; do i=$((i+1)); curl -s -o /dev/null -X POST "${WEB}/gate/in?car=CLUB%20$i"; sleep 0.8; done`);
}

export function found(text) {
  if (text === undefined) return ["There is no file when.txt yet."];
  const times = [...text.matchAll(/(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d)/g)].map(m => `${m[1]} ${m[2]}`), wrong = [];
  if (times.length !== 2) return [`when.txt should have two times, such as 1994-06-01 10:00:00. We found ${times.length}.`];
  if (times[0] !== date(LAST)) wrong.push(`${times[0]} is not the last second in which the museum knew the time.`);
  if (times[1] !== date(-(2 ** 31))) wrong.push(`One second later, the museum did not believe that it is ${times[1]}.`);
  return wrong;
}

// Terry looks at the clock, and at how much room a time takes in the database
async function terry(vm) {
  const now = Number((await vm.mustExec("date -u +%s")).trim());
  if (now <= LAST) return [`The machine believes that it is ${date(now)}. "Nice," says Terry. "Can you do that for the whole world, too?"`];
  const sizes = await sql(vm, "select a.attrelid::regclass, a.attname, t.typname, t.typlen from pg_attribute a join pg_type t on t.oid = a.atttypid where a.attrelid::regclass::text in ('exhibits', 'gate', 'payments', 'tickets') and a.attname in ('at', 'made', 'opened')");
  if (sizes.length !== 5) return ["A column with a time (at, made, opened) is missing in the database."];
  return sizes.filter(([, , , size]) => size !== "4").map(([table, column, type]) => `Terry has found the type ${type} in ${table}.${column}. "Four bytes!" he says. "Not eight, and not a novel. Out of my museum!"`);
}
const TEST = "STILL UP", tidy = vm => sql(vm, `delete from gate where car = '${TEST}'; delete from payments where car = '${TEST}'; delete from tickets where kind = '${TEST}';`);
// The same, tonight and at other times. In the end it is as late as it would be
const LATER = ["2062-05-05 12:00:00", "2098-10-10 10:10:10"];
async function times(vm, work) {
  const from = Number((await vm.mustExec("date -u +%s")).trim()), real = Date.now();
  try {
    for (const at of [undefined, ...LATER]) {
      if (at) await vm.clock(at);
      const wrong = await work(at ? `On ${at.slice(0, 10)}` : "Tonight", async () => Number((await vm.mustExec("date -u +%s")).trim())); if (wrong.length) return wrong;
    }
    return [];
  } finally { await tidy(vm); await vm.clock(date(from + Math.round((Date.now() - real) / 1000))); }
}
const near = (text, at) => { const m = /(-?\d+-\d\d-\d\d \d\d:\d\d:\d\d)/.exec(text ?? ""); return m && Math.abs(seconds(m[1]) - at) < 90; };

async function open(vm) {
  const early = await terry(vm); if (early.length) return early;
  for (let i = 0; i < 20 && !await web(vm, "GET", "/"); i++) await sleep(1000);
  return times(vm, async (when, now) => {
    const wrong = [], at = await now(), page = await web(vm, "GET", "/"), lines = page.split("\n");
    for (const [name, made, opened] of EXHIBITS) {
      const line = lines.find(l => l.startsWith(`${name}:`)); if (!line) return [`${when}, the exhibition does not show "${name}". It says: ${page.slice(0, 120) || "nothing"}`];
      const age = Math.floor((at - seconds(`${made} 00:00:00`)) / 31556952), says = Number(/(-?\d+) years/.exec(line)?.[1]);
      if (!line.includes(made) || Math.abs(says - age) > 1) wrong.push(`${when}, the exhibition says about one that was made on ${made}: "${line}"`);
      else if (/on show/.test(line) !== seconds(`${opened} 00:00:00`) <= at) wrong.push(`${when}, the exhibition says about one that opens on ${opened}: "${line}"`);
    }
    if (wrong.length) return wrong.slice(0, 3);
    const cars = (await web(vm, "GET", "/gate")).split("\n");
    for (const [car, came] of [HERE, ["CLUB 1"]]) {
      const line = cars.find(l => l.startsWith(`${car}:`)); if (!line) { if (came) wrong.push(`${when}, the car park has forgotten ${car}.`); continue; }
      if (came && (!line.includes(came) || Math.abs(Number(/owes (-?\d+)/.exec(line)?.[1]) - hours(seconds(came), at)) > 2)) wrong.push(`${when}, ${car}, which came at ${came}, gets the bill: "${line}"`);
    }
    const odd = cars.find(l => /^CLUB/.test(l) && !l.includes("2038-01-19 03:14:")); if (odd) wrong.push(`${when}, the car park says about the club, which came at 03:14 tonight: "${odd}"`);
    if (wrong.length) return wrong;
    const came = await web(vm, "POST", `/gate/in?car=${TEST}`); if (!near(came, await now())) return [`${when}, a car came, and the gate said: "${came.slice(0, 160)}"`];
    const back = await now() + 2 * 3600 + 1200; await vm.clock(date(back)); const went = await web(vm, "POST", `/gate/out?car=${TEST}`);
    if (!near(went, back) || !/pays 6 euros/.test(went)) return [`${when}, a car was here for 2 hours and 20 minutes, which is 6 euros. The gate said: "${went.slice(0, 160)}"`];
    return terry(vm);
  });
}
const REAL = "(at::bigint & 4294967295)";
async function till(vm) {
  const early = await terry(vm); if (early.length) return early;
  return times(vm, async (when, now) => {
    const at = await now(), midnight = at - at % 86400, sold = await web(vm, "POST", `/sell?kind=${TEST}`);
    const [[written] = []] = await sql(vm, `select ${REAL} from tickets where kind = '${TEST}' order by id desc limit 1`);
    if (!written) return [`${when}, somebody wanted a ticket. The till said: "${sold.slice(0, 160)}"`];
    if (Math.abs(Number(written) - at) > 90) return [`${when}, we bought a ticket. In the database, it has another time than the one of now.`];
    const [[count]] = await sql(vm, `select count(*) from tickets where ${REAL} >= ${midnight} and ${REAL} <= ${at + 90}`), today = (await web(vm, "GET", "/today")).split("\n");
    if (today[0] !== `sold today: ${count}`) return [`${when}, ${count === "1" ? "one ticket was" : `${count} tickets were`} sold since midnight. The list /today says: "${today[0].slice(0, 160)}"`];
    if (!today.at(-1).includes(TEST) || !near(today.at(-1), at)) return [`${when}, we bought a ticket. The list /today says about it: "${today.at(-1).slice(0, 160)}"`];
    return terry(vm);
  });
}
async function bills(vm) {
  const wrong = [], rows = await sql(vm, `select car, euro, ${REAL} from payments order by id`);
  for (const [car, came, went] of GONE) {
    const mine = rows.filter(r => r[0] === car), euro = hours(seconds(came), seconds(went));
    if (mine.length !== 1) wrong.push(`${car} has ${mine.length || "no"} payment${mine.length === 1 ? "" : "s"} in the database. It should be one.`);
    else if (Number(mine[0][1]) !== euro) wrong.push(`${car} was here from ${came.slice(11, 16)} to ${went.slice(11, 16)}, and has paid ${mine[0][1]} euros. That is not what it costs.`);
    else if (Math.abs(Number(mine[0][2]) - seconds(went)) > 90) wrong.push(`The payment of ${car} has another time than the one at which it left.`);
  }
  return wrong.length ? wrong : terry(vm);
}

export const goals = [
  {
    id: "when", title: "Coming soon",
    message: `Night of the Museums, 04:05 in the morning. Terry's Museum of Perfectly Good Computers. Admission: 4 euros. Admiration: free.

LOU: Everything on the big board is "coming soon". Everything! Even the ones that I am standing next to.

TERRY: That's impossible. Nothing in here has been touched since 1994. That is the idea!

LOU: And the car park gives money back. A man just drove away with two million euros.

TERRY: ... In coins?`,
    expressions: { "TERRY: That's impossible": "proud", "TERRY: ... In coins?": "worried", "LOU: Everything on": "shocked", "LOU: And the car park": "shocked" },
    goal: `Open the machine with  npx still-up shell.  The museum is at  curl http://127.0.0.1:8086 , the car park at  /gate , and the book of the gate at  /gate/book.  The program is museum.mjs.

What time does the museum believe that it is? In the book of the gate you can see how it lost its way, while the club for old cars came in. Write two times into the file when.txt, one on each line: the last second in which the museum knew the right time, and the one that it believed in one second later. They look like this:
  1994-06-01 10:00:00
  1994-06-01 10:00:01`,
    hints: [
      "curl http://127.0.0.1:8086/gate/book | less  Go down slowly, until the club comes. What comes after the line of 03:14:07?",
      "docker logs museum  has the same times. If no car came in exactly that second, look at the ones before and after it, and count.",
      "The museum counts seconds since 1970. Which number was the last one that was right?  date -u -d '2038-01-19 03:14:07' +%s  Does it look round to you? Perhaps in another way of writing:  printf '%x\\n' NUMBER",
    ],
    async check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "when.txt"), "utf8"); } catch { /* not there */ }
      const wrong = found(text);
      return wrong.length ? { wrong } : { right: "From one second to the next, the museum went back 136 years. Terry: \"A good year. No computers at all, but nothing broken either.\"" };
    },
  },
  {
    id: "open", title: "Four bytes are enough",
    message: `YOU: It is the number for the time, Terry. It has 32 bits, and they are full.

TERRY: Full? I have never filled anything!

YOU: Everybody else has taken 64 for that.

TERRY: SIXTY-FOUR! Do you know how many bits that is? That is twice as many! In my museum, a time has 32 bits, or it goes out by the same door that you came in.

LOU: He means it. He has measured my telephone.`,
    expressions: { "TERRY: Full?": "frustrated", "TERRY: SIXTY-FOUR": "shocked", "LOU: He means": "frustrated" },
    goal: `The board and the car park must be right again: what is on show and what is coming soon, how old it is, when a car came, and what it owes. Not only tonight. We will also look in 2062 and in 2098, "as a museum thinks in long times," says Terry.

Terry's rule: in the database, a time keeps its four bytes. He looks at the columns at, made and opened himself. And he does not let anybody put back the clock.

Change museum.mjs, and bring it out with  sh system.sh.  The database is at  docker exec -it db psql -U postgres museum.  The till comes later, and so does the man with the two million.`,
    hints: [
      "32 bits are 4294967296 different numbers. Half of them are used for times before 1970. Does a car park need those?",
      "In JavaScript,  n | 0  makes 32 bits of a number and reads them with a sign.  n >>> 0  makes the same 32 bits, and reads them without one. Try it:  docker exec museum node -p '[2147483648 | 0, -2147483648 >>> 0]'",
      "The type integer of PostgreSQL always has a sign. But it is the same four bytes. So write with  | 0  and read with  >>> 0 , and nothing in the database has to change. What was written after 03:14 is right already: only the reading was wrong.",
      "Careful with those who are really older than 1970. Without its sign, a computer from 1962 becomes one from 2098. The column made must still be read with one. And \"Coming soon\" has a real one now: look at the telephone.",
      "In museum.mjs: now() with  >>> 0 ; each ${now()} inside of an insert becomes  ${now() | 0} ; and each Number(at), Number(opened) and Number(came) becomes  (Number(...) >>> 0).  Number(made) stays.",
    ],
    async check({ vm }) {
      const wrong = await open(vm);
      return wrong.length ? { wrong } : { right: "The board is right, tonight and in 2098. Terry has counted the bytes twice. Four." };
    },
  },
  {
    id: "till", title: "One adult, one child",
    message: `LOU: There is a queue at the till. It does not sell anything. It says "integer out of range".

TERRY: At least it says something. That is an honest till.

LOU: And it has forgotten who came tonight.

TERRY: See? It is not perfect. It is only perfectly good.`,
    expressions: { "TERRY: At least it says": "proud", "TERRY: See? It is not": "proud", "LOU: There is a queue": "worried", "LOU: And it has forgotten": "frustrated" },
    goal: `The till must sell tickets again:  curl -X POST 'http://127.0.0.1:8086/sell?kind=adult' . And the list of the day,  curl http://127.0.0.1:8086/today , must show everything that was sold since midnight, with the right time.

This, too, must work tonight, in 2062 and in 2098, and with four bytes for each time.

Two programs have met the same moment. One went on with a wrong number, and the other one refused. Which one was better?`,
    hints: [
      "Here, it is not JavaScript that asks for the time, but PostgreSQL: extract(epoch from now())::integer. It has no bits to spare, and says so.",
      "The shortest way: the program knows the time already. Let it write  ${now() | 0}  as at the gate.",
      "And the list? It asks for  at >= midnight.  Tickets from before 03:14 have large numbers in the database, and those after it have negative ones. Which ones are \"later\" for PostgreSQL?",
      "Read them without a sign before you compare:  (at::bigint & 4294967295) >= ...  On the way through a question, a number may have more bits. Terry only looks at what is kept. Midnight is  now() - now() % 86400  in JavaScript.",
    ],
    async check({ vm }) {
      const wrong = await till(vm);
      return wrong.length ? { wrong } : { right: "\"One adult, one child, one ticket for the year 2098.\" The queue is gone." };
    },
  },
  {
    id: "bills", title: "Two million, in coins",
    message: `The door opens. A man comes in, with an envelope.

MAN: I was here tonight. Your machine at the gate has told me that I pay minus two million euros. I think that this is not right.

TERRY: An honest man! Did you like the museum?

MAN: Very much. I'd like to pay for the parking, please.

LOU: There were some more like him tonight. I mean, with minus.`,
    expressions: { "TERRY: An honest man": "happy", "LOU: There were some": "worried", "MAN: I was here": "worried", "MAN: Very much": "happy" },
    goal: `In the table payments, some cars have paid an absurd amount in this night. Write the right one: 2 euros for each hour that has begun, from when they came until they went. The table gate knows both. All other payments are right, and stay as they are.

  docker exec -it db psql -U postgres museum`,
    hints: [
      "select * from payments;  shows who it is. When did they come and go? The book of the gate reads it correctly now:  curl http://127.0.0.1:8086/gate/book",
      "Count it for each one by hand, as there are not many. From 01:02 to 03:31 are three hours that have begun: 6 euros.  update payments set euro = 6 where car = '...';",
      "Or let the database count:  update payments p set euro = 2 * ceil(((o.at::bigint & 4294967295) - (i.at::bigint & 4294967295)) / 3600.0) from gate i, gate o where i.car = p.car and i.what = 'in' and o.car = p.car and o.what = 'out' and p.euro < 0;",
    ],
    async check({ vm }) {
      const wrong = await bills(vm);
      return wrong.length ? { wrong } : { right: "The man has paid, and bought a ticket for the next Night of the Museums as well. Terry has given him a floppy disk. It is empty. \"Nearly new!\"" };
    },
  },
];

export const end = `05:30. The last visitors go home.

LOU: So now it is good for ever?

YOU: Until the 7th of February 2106. At 06:28 and 15 seconds.

TERRY: On the 8th, I am on holiday.

What happened: many computers count the time in seconds since 1970. With 32 bits and a sign, the largest number is 2147483647, and that was the 19th of January 2038, 03:14:07. One second later, the same bits meant a day in December 1901. The museum believed it, and went on. The till refused. The first one made wrong bills for an hour, and the second one made a queue, but nothing that anybody had to repair.

To take with you: a number in a computer is only bits, and the program that reads it decides what they mean. Two that read them in different ways will not agree, and neither of them will notice. What has been written is not always broken when it looks so: first find out how to read it. If you must stop in time, stop with an error, and not with a wrong answer. And everybody else should simply take 64 bits. But do not tell Terry.`;
export const endExpressions = { "TERRY: On the 8th": "proud", "LOU: So now": "happy" };
