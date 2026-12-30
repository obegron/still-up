// SPOILERS. The story, the hints and the checks of level checkout. Play it first.
import fs from "node:fs";
import path from "node:path";

const sleep = ms => new Promise(done => setTimeout(done, ms));
const sql = async (vm, text) => (await vm.mustExec("docker exec -i db psql -U postgres -qtA -v ON_ERROR_STOP=1", { input: text })).trim();
// Our own customers. They run from the first image of the shop, which the player's later ones do not replace
const CROWD = `import json, sys, threading, time, urllib.error, urllib.request
number, patience = int(sys.argv[1]), float(sys.argv[2])
def order(i):
    customer = f"crowd-{time.time_ns()}-{i}"
    body = json.dumps({"customer": customer, "article": ["bench", "chair", "table"][i % 3], "amount": 1 + i % 2}).encode()
    try:
        with urllib.request.urlopen("http://127.0.0.1:8400/checkout", body, timeout=patience) as answer: status, text = answer.status, answer.read().decode()
    except urllib.error.HTTPError as error: status, text = error.code, error.read().decode()
    except Exception as error: status, text = 0, repr(error)
    print(json.dumps({"customer": customer, "status": status, "text": text}), flush=True)
all = [threading.Thread(target=order, args=(i,)) for i in range(number)]
for one in all: one.start()
for one in all: one.join()
`;
async function crowd(vm, number, patience) {
  const out = await vm.mustExec(`docker image inspect still-up-crowd >/dev/null 2>&1 || docker tag shop still-up-crowd; docker run --rm -i --network host still-up-crowd python3 - ${number} ${patience}`, { input: CROWD });
  return out.trim().split("\n").map(line => { const answer = JSON.parse(line); let state; try { state = JSON.parse(answer.text).state; } catch { /* no JSON */ } return { ...answer, state }; });
}
const articles = async vm => { const [{ body, code }] = await vm.web([`${vm.patient} -m 15 http://127.0.0.1:8400/articles`]); return code === "200" && /"chair"/.test(body); };

// A program that was just started again needs a moment until it listens. One that hangs does listen, so this waits for nobody in vain
const listening = vm => vm.exec(`docker exec gateway sh -c 'for name in 127.0.0.1 stock payments orders; do for i in $(seq 30); do wget -T 3 -qO /dev/null http://$name/health 2>/dev/null && break; sleep 1; done; done'`);

// What the books say: pieces that are gone from the warehouse and belong to no paid order, and what was charged
async function books(vm) {
  const { missing, paid, last } = JSON.parse(await sql(vm, `select json_build_object(
    'missing', (select json_object_agg(d.article, d.amount - s.amount - coalesce((select sum(amount) from orders o where o.article = d.article and o.state = 'paid'), 0)) from delivered d join stock s using (article)),
    'paid', (select coalesce(json_agg(json_build_array(id, customer, amount)), '[]') from orders where state = 'paid' and id > 700), 'last', (select max(id) from orders));`));
  const { out } = await vm.exec("docker exec payments cat /data/charges 2>/dev/null");
  return { missing, paid, last, charges: out.trim().split("\n").filter(Boolean).map(line => line.split(" ").map(Number)) };
}
// What does not fit together, in orders after number `from`. `before` is what was missing already
export function trouble({ missing, paid, charges }, from = 700, before = {}) {
  const wrong = [], mine = charges.filter(([id]) => id > from), sold = new Map(paid.filter(([id]) => id > from).map(([id, , amount]) => [id, amount])), ids = mine.map(([id]) => id);
  const taken = Object.entries(missing).map(([article, n]) => [article, n - (before[article] ?? 0)]), pieces = list => list.map(([article, n]) => `${article} ${Math.abs(n)}`).join(", ");
  const gone = taken.filter(([, n]) => n > 0), extra = taken.filter(([, n]) => n < 0), unpaid = [...new Set(ids)].filter(id => !sold.has(id)), free = [...sold.keys()].filter(id => !ids.includes(id));
  if (gone.length) wrong.push(`Pieces are gone from the warehouse, and no paid order has them: ${pieces(gone)}.`);
  if (extra.length) wrong.push(`The warehouse has more than there can be: ${pieces(extra)}.`);
  if (unpaid.length) wrong.push(`Customers were charged for an order that the shop does not know as paid: ${unpaid.length}, for example number ${unpaid[0]}.`);
  if (free.length) wrong.push(`Orders are "paid", but the payments have never charged them: ${free.length}, for example number ${free[0]}.`);
  if (new Set(ids).size < ids.length) wrong.push("Somebody was charged twice for the same order.");
  return wrong;
}
// The shop may need a moment to bring things in order
async function settled(vm, seconds, from, before) {
  let wrong, now;
  for (const end = Date.now() + seconds * 1000; ;) { now = await books(vm); wrong = trouble(now, from, before); if (!wrong.length || Date.now() > end) return { wrong, now }; await sleep(2000); }
}
// What was wrong before a check is not the fault of this check
async function begin(vm) { const { now } = await settled(vm, 10); return { from: now.last, before: now.missing }; }
// What the customers were told, and what is true
function told(answers, { paid }) {
  const has = new Set(paid.map(([, customer]) => customer)), wrong = [];
  const lie = answers.filter(({ state, customer }) => state === "paid" && !has.has(customer)).length, secret = answers.filter(({ status, customer }) => status >= 400 && has.has(customer)).length;
  if (lie) wrong.push(`${lie} customers were told that they have paid, and there is no paid order of theirs.`);
  if (secret) wrong.push(`${secret} customers got an error, but paid all the same.`);
  return wrong;
}
async function connections(vm) {
  const [orders, stock, others] = (await sql(vm, "select (select rolconnlimit from pg_roles where rolname = 'orders'), (select rolconnlimit from pg_roles where rolname = 'stock'), (select count(*) from pg_stat_activity where client_addr is not null and client_addr <> '127.0.0.1' and usename not in ('orders', 'stock'));")).split("|").map(Number);
  return orders === 4 && stock === 4 && !others ? [] : ["The database gives orders and stock four connections each. It has no memory for more, and that must stay so."];
}

const RIGHT = ["orders payments", "payments orders", "orders connection"], NAMES = ["gateway", "orders", "payments", "stock", "db", "connection"];
export function circle(text) {
  if (text === undefined) return ["There is no file circle.txt yet."];
  const wrong = [], found = new Set(); let customers;
  for (const line of text.toLowerCase().split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"))) {
    const waits = /^(\w+) waits for (?:a |the )?(\w+)$/.exec(line), number = /^customers:? (\d+)$/.exec(line);
    if (number) customers = Number(number[1]);
    else if (!waits || waits.slice(1).some(name => !NAMES.includes(name))) wrong.push(`circle.txt: we do not understand "${line.slice(0, 60)}". A line is like "gateway waits for stock". The names are ${NAMES.join(", ")}.`);
    else found.add(`${waits[1]} ${waits[2]}`);
  }
  if (customers === undefined) wrong.push("circle.txt: there is no line such as \"customers 100\".");
  if (wrong.length) return wrong;
  const good = RIGHT.filter(pair => found.has(pair)).length, other = found.size - good;
  if (good < RIGHT.length) wrong.push(good ? "Some of it is right, but the circle is not closed yet. Whoever waits in it must be waited for, too." : "None of these lines belongs to the circle.");
  if (other) wrong.push(`${other === 1 ? "One line does" : `${other} lines do`} not belong to the circle. ${other === 1 ? "It" : "They"} may be true, but without ${other === 1 ? "it" : "them"} the shop would hang as well.`);
  if (!wrong.length && customers !== 4) wrong.push(`The circle is right. But it is not ${customers} customers: ${customers > 4 ? "fewer are enough" : "with so few, one after the other gets through"}.`);
  return wrong;
}

async function busy(vm) {
  await listening(vm);
  const wrong = await connections(vm); if (wrong.length) return wrong;
  const { from, before } = await begin(vm), answers = await crowd(vm, 40, 70), silent = answers.filter(({ status }) => !status).length;
  if (silent) return [`40 customers ordered at the same moment. ${silent} of them never got an answer.`];
  const { wrong: books, now } = await settled(vm, 75, from, before), names = new Set(answers.map(({ customer }) => customer)), paid = now.paid.filter(([, customer]) => names.has(customer)).length;
  // Counted at the end, and only a few: on a slow computer, a shop with short limits sends many away, or tells them later. That is no fault as long as the books are right
  if (paid < 4) wrong.push(`Of 40 customers at the same moment, ${paid} could buy something. It is fine to send some away when it is full, but not nearly all.`);
  wrong.push(...books, ...told(answers, now));
  if (!wrong.length && (await crowd(vm, 1, 40))[0].state !== "paid") wrong.push("After the crowd, a single customer could not buy anything.");
  return wrong;
}
const FROZEN = { payments: "The payments did not answer any more", stock: "The warehouse did not answer any more" };
async function frozen(vm) {
  await listening(vm);
  const wrong = await connections(vm); if (wrong.length) return wrong;
  for (const [name, story] of Object.entries(FROZEN)) {
    const { from, before } = await begin(vm); let answers, browsing = true;
    await vm.mustExec(`docker pause ${name}`);
    try { answers = await crowd(vm, 12, 45); if (name === "payments") browsing = await articles(vm); } finally { await vm.exec(`docker unpause ${name}`); }
    const silent = answers.filter(({ status }) => !status).length, happy = answers.filter(({ state }) => state === "paid").length;
    if (silent) wrong.push(`${story}. Of 12 customers, ${silent} waited for much longer than 20 seconds, and got no answer.`);
    if (happy) wrong.push(`${story}, and ${happy} customers were told that they have paid.`);
    if (!browsing) wrong.push(`${story}, and then nobody could see the articles.`);
    if (silent) return wrong;
    const { wrong: books, now } = await settled(vm, 75, from, before);
    wrong.push(...[...books, ...told(answers, now)].map(text => `${story}, and later it did again. ${text}`));
    if (!wrong.length && (await crowd(vm, 1, 40))[0].state !== "paid") wrong.push(`${story}, and later it did again. But a customer who came then could not buy anything.`);
    if (wrong.length) return wrong;
  }
  return wrong;
}

const last = "select last_value from orders_id_seq;";
async function alarm(vm, dir) {
  if (!fs.existsSync(path.join(dir, "alarm.sh"))) return ["There is no alarm.sh yet."];
  const wrong = [], look = async () => { const { code, out } = await vm.exec("timeout 60 sh alarm.sh 2>&1 </dev/null"); return { code, line: out.trim().split("\n").at(-1).trim() }; }, said = ({ code, line }) => code === 143 ? "alarm.sh was not at its end after a minute." : `alarm.sh ended with the exit code ${code}, and said: "${line.slice(0, 100)}"`;
  const well = ({ code, line }) => code === 0 && /^all is well/i.test(line);
  await listening(vm);
  if (!await articles(vm)) return ["The shop itself does not answer now. Bring it up first."];
  const number = await sql(vm, last);
  for (let i = 0; i < 2; i++) { const r = await look(); if (!well(r)) return [`The shop is well. ${said(r)}`]; }
  if (await sql(vm, last) !== number) wrong.push("alarm.sh has ordered something. Somebody would have to pay for that, every minute.");
  for (const name of ["payments", "stock", "orders", "db"]) {
    await vm.mustExec(`docker pause ${name}`); let r; try { r = await look(); } finally { await vm.exec(`docker unpause ${name}`); }
    if (r.code === 0 || !new RegExp(`^cause: ${name}\\b`, "i").test(r.line)) wrong.push(`We froze ${name}. ${said(r)}`);
  }
  // Every program answers /health and the database a question, but no order can be made. Whom it blames is all the same here
  await vm.mustExec(`docker exec -d db psql -U postgres -c "begin; lock table orders in access exclusive mode; select pg_sleep(600)"`); await sleep(2000);
  let r; try { r = await look(); } finally { await sql(vm, "select pg_terminate_backend(pid) from pg_stat_activity where query like '%pg_sleep(600)%' and pid <> pg_backend_pid();"); }
  if (r.code === 0 || !/^cause: \w/i.test(r.line)) wrong.push(`We held the orders in the database, so that all connections of the program orders were busy. Nobody could buy anything, and every program still said that it is healthy. ${said(r)}`);
  return wrong;
}

// The image needs the internet, and in the time of the story its certificates have ended. So it is made before the clock moves
export async function prepare(vm) {
  await Promise.all([vm.mustExec("docker build -q -t shop shop"), vm.mustExec("docker network create shop")]);
}
export async function ready(vm) {
  return (await vm.exec("for i in $(seq 90); do curl -sf -m 5 -o /dev/null http://127.0.0.1:8400/articles && exit 0; sleep 1; done; exit 1")).code === 0;
}
// The blog has written about us. When the player comes, it has happened already
export async function after(vm) {
  await vm.mustExec("docker tag shop still-up-crowd");
  for (let i = 0; i < 4; i++) { await crowd(vm, 40, 10); if (!(await crowd(vm, 1, 6))[0].status) return; }
  throw new Error("The shop does not hang, although it should");
}

export const goals = [
  {
    id: "circle", title: "A blog wrote about us",
    message: `Thursday, 02:40. Your telephone.

RUNA: A blog has written about our benches! Ten minutes later, nobody could buy anything. The page just turns and turns.

YOU: What does the monitoring say?

RUNA: All green. Every container is "healthy". There is no error in any log, and the computer has nothing to do. You can even see the articles! Only buying does not work.

YOU: And the visitors?

RUNA: Gone, long ago. It still does not work. Yesterday we gave the database twice the memory. Shall I just restart everything?

YOU: Not yet. It will never tell us more than now.`,
    expressions: { "RUNA: A blog": "shocked", "RUNA: All green": "worried", "RUNA: Gone, long": "frustrated" },
    goal: `The shop hangs right now, so look at it before you restart anything. It has five programs: gateway, orders, payments, stock and the database db. Four of them are in shop/ . The page to buy is POST /checkout at the gateway.

Somebody waits for somebody, who waits for somebody, and in the end for the first one. Find this circle, and write it into the file circle.txt, one line for each that waits. The names are gateway, orders, payments, stock, db, and connection, which is one of the connections to the database that a program has. Only those that are part of the circle.

And a last line: how many customers at the same moment are enough, at least? For example:
  gateway waits for stock
  stock waits for a connection
  customers 100`,
    hints: [
      "Who talks to whom at the moment? An open connection that nobody closes is somebody who waits:  docker exec orders netstat -tn  and the same in payments, stock and gateway.",
      "And the database? Ask it what its users are doing, and since when:  docker exec db psql -U postgres -c \"select usename, state, now() - state_change as since, query from pg_stat_activity where usename in ('orders', 'stock')\"  What does \"idle in transaction\" mean, and how many of them are there?",
      "Follow one customer through shop/orders.py. From which line to which line does it have a connection to the database, and whom does it ask in the meantime? Then read what payments.py does, before it can answer.",
      "An order keeps one of the four connections while it waits for the payments. The payments ask the orders for /limit, and for that, the orders need one more connection. How many orders does it take until there is none left?",
    ],
    async check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "circle.txt"), "utf8"); } catch { /* not there */ }
      const wrong = circle(text);
      return wrong.length ? { wrong } : { right: "That is the circle. Nobody in it is ill, each of them is only polite, and waits. For ever." };
    },
  },
  {
    id: "again", title: "Open the shop",
    message: `RUNA: So nobody is broken, and nothing works. I have worked in places like that.

And now? The next customers come with the first train, in three hours.

YOU: Now we may restart something. But let me first think of what those are doing who are in the middle of it.`,
    expressions: { "RUNA: So nobody": "frustrated" },
    goal: `Get the shop to sell again, as it is, with as little damage as possible. The repair comes later.

And then look at the books: some customers were in the middle of an order. What has become of their money, and of their goods? Every piece that has ever come from the factory (table delivered) must either be in the warehouse (table stock) or in a paid order (table orders). Bring that in order. The 700 old orders stay as they are.`,
    hints: [
      "The circle is broken when one of them lets go. It is enough to restart one program. Which one has the most to lose, and which one makes that all who wait are sent away?",
      "docker restart orders  All transactions that were open are rolled back: no order, and nothing charged. But the warehouse is another program, and has a transaction of its own, which was finished long before.",
      "Compare:  select d.article, d.amount as delivered, s.amount as stock, (select sum(o.amount) from orders o where o.article = d.article and o.state = 'paid') as sold from delivered d join stock s using (article)",
      "update stock s set amount = d.amount - (select sum(o.amount) from orders o where o.article = s.article and o.state = 'paid') from delivered d where d.article = s.article  Do that at a moment when nobody orders.",
    ],
    async check({ vm }) {
      const old = await sql(vm, "select count(*), sum(amount) from orders where id <= 700 and state = 'paid';");
      if (old !== "700|1750") return { wrong: ["Some of the 700 old orders are not there any more, or were changed."] };
      await listening(vm);
      const [answer] = await crowd(vm, 1, 40);
      if (answer.state !== "paid") return { wrong: [answer.status ? `A customer tried to buy something, and got: ${answer.text.slice(0, 120)}` : "A customer tried to buy something, and got no answer."] };
      const { wrong } = await settled(vm, 6);
      return wrong.length ? { wrong } : { right: "The shop sells, and each bench, chair and table is where the books say." };
    },
  },
  {
    id: "crowd", title: "The blog has more readers",
    message: `RUNA: The blog has written again: "Shop is back!" With a link.

YOU: How many readers do they have?

RUNA: More than four.`,
    expressions: { "RUNA: The blog": "worried" },
    goal: `Repair the cause in shop/ . Forty customers at the same moment must each get an answer, and if possible their furniture. When it is too full, the shop may send some away with an error, but then they must not be charged, and their goods stay in the warehouse.

The database gives each program four connections, and has no memory for more. What payments charges is written in its book, /data/charges, and that stays. So do the tables orders, stock and delivered, but you may add columns and tables. Build and replace with  sh system.sh orders  or another program, and try it with  sh customers.sh 40`,
    hints: [
      "A longer time, more connections or a restart every night only move the number. The circle must not be possible. Which of the three lines in your circle.txt can you take away?",
      "A connection to the database is rare here, and an answer from another program can take long. So never hold the first while you wait for the second.",
      "Write the order and commit, then give the connection back. Ask the stock and the payments without one. Then take a connection again, only to write the result.",
      "Three separate blocks  with pool.connection() as db:  in place of one, each with a single question to the database. Think of what is left behind now if something fails in between: the order is there already.",
    ],
    async check({ vm }) {
      const wrong = await busy(vm);
      return wrong.length ? { wrong } : { right: "Forty at once, everybody has an answer, and the books are right." };
    },
  },
  {
    id: "frozen", title: "Silence",
    message: `RUNA: It works! I have ordered a bench myself.

Our bank just wrote. They will be "restructuring their systems" next week. It can happen that the payments do not answer now and then.

YOU: Do they say no, or do they say nothing?

RUNA: Does that make a difference?

YOU: All the difference in the world. If somebody says nothing, then you do not know whether they have heard you.`,
    expressions: { "RUNA: It works": "happy" },
    goal: `A program that says nothing must never again hold up all the others. We freeze payments (docker pause payments), and later stock, and customers go on ordering in the meantime.

- Each customer gets an answer within 20 seconds. It can be a paid order, an error, or "we will see": the status 202, with "state": "pending". But no lie: who gets an error is never charged.
- The articles can be seen while the payments are silent.
- When the silent one is back, it goes on with everything that it has got. Within half a minute, everything must fit together again by itself: who was charged has a paid order, a paid order has its goods, and all other goods are in the warehouse. Nobody is charged twice.`,
    hints: [
      "urlopen(..., timeout=5) gives up after five seconds. Each program that asks must have more patience than the one that it asks, or the customer hears nothing of the result. But giving up does not mean that it did not happen: the request lies there, and will be done later. So who gives up while waiting for an order may say \"pending\", but never \"error\".",
      "Write down what you are about to do before you do it, as a state of the order: new, charging, paid, cancelled. Then a thread in orders can finish what was left over, every second or so, also after a crash.",
      "The payments: an order that is charged already is not charged again. So for an order in the state charging, just ask again until there is an answer. Until then it is \"pending\", for the customer too.",
      "The stock: it should know for which order something is reserved, for example in a table reservations with the number of the order as its key. Then you can say \"give back what order 812 has\", as often as you like. And if that comes before the late reservation, the stock must remember it, and refuse that one.",
      "In the stock, both in one transaction:  insert into reservations values (number, 'held') on conflict do nothing  and only if that has changed one line, take the pieces. To give back: insert 'released', and if there was a line already, change it from held to released, and only if that has changed something, give the pieces back.",
    ],
    async check({ vm }) {
      const wrong = await frozen(vm);
      return wrong.length ? { wrong } : { right: "First the payments were silent, then the warehouse. Every customer has got an answer, and it was true. Nothing is lost, and nobody was charged for nothing." };
    },
  },
  {
    id: "alarm", title: "Healthy",
    message: `RUNA: One thing I do not understand. All was green that night. Was that a lie?

YOU: No. Each program was asked "do you live?", and it did.

RUNA: Then ask them something better.`,
    expressions: { "RUNA: One thing": "worried" },
    goal: `Write alarm.sh. It will run in the machine every minute, and looks once at the shop. When all is well, its last line is  all is well  and its exit code is 0. When customers cannot buy, its last line is  cause: NAME  and the exit code is not 0. NAME is the program that is the cause: payments, stock, orders, db or gateway. It is not one that only waits for the cause.

It must be at its end within a minute, whatever happens, and it must not order anything. We freeze one program after the other. And we will try a night like that one, when every program answers /health, and nobody can buy anything.`,
    hints: [
      "/health only shows that a program can answer. Ask for something that needs the same things as an order, such as a connection to the database: /articles for the stock, /limit for the orders.",
      "Who needs whom? The database needs nobody, the stock needs the database, the orders need the database. Ask in this order, and stop at the first who is silent: all after it only wait for that one.",
      "Every question needs an end:  timeout 12 docker exec gateway wget -T 8 -qO /dev/null http://orders/limit || { echo \"cause: orders\"; exit 1; }  And the database:  timeout 12 docker exec db psql -U postgres -c \"select 1\"",
    ],
    async check({ vm, dir }) {
      const wrong = await alarm(vm, dir);
      return wrong.length ? { wrong } : { right: "Five bad nights, five alarms, each with the right name. And silence when all was well." };
    },
  },
];

export const end = `Saturday, 11:00. The blog has published a list, "Ten shops that survived us". You are number four.

RUNA: Number four! What did the other three do better?

YOU: Fewer customers.

What happened: an order held a connection to the database while it asked the payments. The payments asked the orders for the number of open orders, and for that, the orders needed another connection. With three customers there was always one left. With four at the same moment, all were taken, and everybody waited for somebody else. No program was broken, none was busy, and so nothing was red. As nobody ever gave up, it did not end when the customers had gone.

To take with you: never hold something rare while you wait for somebody else. Give each question an end, but remember that no answer is not a no: it may still happen, later. So write down what you are about to do, make each step so that doing it twice does no harm, and let somebody finish what is left. And do not ask a program whether it lives. Ask it for what your customers want.`;
export const endExpressions = { "RUNA: Number four": "proud" };
