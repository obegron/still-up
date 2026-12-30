// SPOILERS. The story, the hints and the checks of level rush. Play it first.
// No verdict looks at a clock. What makes the shop fail is that the organiser takes five questions at a time, on any computer.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { elsewhen } from "../../../lib/elsewhen.mjs";

const original = name => fs.readFileSync(fileURLToPath(new URL(`../files/${name}`, import.meta.url)), "utf8");
// Order numbers that nobody had before, as the shop may remember those of an earlier check
const fresh = () => `c${Math.random().toString(36).slice(2, 9)}`;
// Our own copy of the crowd, as the player can have changed theirs
async function crowd(vm, options) {
  options.name ??= fresh();
  const { out, err } = await vm.exec(`docker rm -f still-up-crowd >/dev/null 2>&1; docker run --rm -i --name still-up-crowd --network parcels node:24-alpine node --input-type=module - '${JSON.stringify({ ...options, json: true })}'`, { input: original("crowd.mjs") });
  try { return JSON.parse(out.trim().split("\n").at(-1)); } catch { throw new Error(`The crowd did not come: ${err || out}`); }
}
const practice = (vm, left) => vm.mustExec(`docker run --rm --network parcels --entrypoint curl nginx:alpine -s 'http://organiser:4000/practice?left=${left}'`);
const state = async vm => JSON.parse((await vm.mustExec("docker run --rm --network parcels --entrypoint curl nginx:alpine -s http://organiser:4000/all")).trim());
const many = (n, one, more) => n === 1 ? `One ${one}` : `${n} ${more}`;
// The containers of our shop: there can be more than one
const SHOPS = "docker ps -q --filter name=^tickets";

async function open(vm, dir) {
  if (fs.readFileSync(path.join(dir, "organiser/server.mjs"), "utf8") !== original("organiser/server.mjs")) return ["The program in organiser/ has changed. That computer is not ours: on Friday, theirs will be as it was."];
  if (!(await vm.exec(SHOPS)).out.trim()) return ["No container runs whose name begins with tickets. `sh system.sh` starts everything."];
  const [home] = await vm.web([`${vm.patient} http://127.0.0.1:8300/`]);
  return home.code === "200" ? [] : ["The website does not answer at port 8300. `docker logs edge` can say why."];
}

async function page(vm) {
  const { looked } = await crowd(vm, { lookers: 300, seconds: 0.5, tickets: 321 });
  if (looked.failed) return [`300 people opened /tour within a second, and ${looked.failed} of them saw an error.`];
  // What is remembered must not be older than ten seconds
  await practice(vm, 77); await vm.exec("sleep 10"); await vm.web(["http://127.0.0.1:8300/tour"]); await vm.exec("sleep 1");
  const [now] = await vm.web(["http://127.0.0.1:8300/tour"]);
  return /Tickets left: 77$/m.test(now.body) ? [] : [`There were 77 tickets left, and more than ten seconds later the page still said: "${/Tickets left.*/.exec(now.body)?.[0] ?? now.body.trim().slice(0, 60)}".`];
}

function accounts(r, tickets) {   // what customers and the organiser say about the orders, side by side
  const wrong = [];
  if (r.noAnswer) wrong.push(`${many(r.noAnswer, "customer", "customers")} pressed "order", and never learned whether they have a ticket.`);
  if (r.twice) wrong.push(`${many(r.twice, "customer has", "customers have")} bought two tickets with one order. They had only pressed the button again.`);
  if (r.forNothing) wrong.push(`${many(r.forNothing, "customer pays", "customers pay")} for a ticket, and we told them something else.`);
  if (r.noTicket) wrong.push(`${many(r.noTicket, "customer was", "customers were")} told "Yes!", and the organiser knows nothing about it.`);
  if (r.twoAnswers) wrong.push(`${many(r.twoAnswers, "customer pressed", "customers pressed")} twice, and got two different answers.`);
  if (!wrong.length && r.sold !== tickets) wrong.push(`${r.buyers} customers wanted a ticket, there were ${tickets}, and only ${r.sold} were sold.`);
  return wrong;
}

async function orders(vm) {
  const r = await crowd(vm, { lookers: 100, buyers: 120, seconds: 1, tickets: 100, presses: 1 }), wrong = [];
  if (r.looked.failed) wrong.push(`While others ordered, ${r.looked.failed} of 100 people who only opened /tour saw an error.`);
  if (r.sawErrors) wrong.push(`${r.sawErrors} of 120 customers pressed "order", and saw an error.`); else wrong.push(...accounts(r, 100));
  if (r.sawErrors && r.twice) wrong.push(`And ${many(r.twice, "customer has", "customers have")} bought two tickets with one order. They had pressed the button twice.`);
  if (wrong.length) return wrong;
  // One of them presses again, much later. The shop has been started again in the meantime
  const { sold } = await state(vm), mine = sold[7]; await practice(vm, 5); await vm.mustExec(`docker run --rm --network parcels --entrypoint curl nginx:alpine -s -X POST 'http://organiser:4000/sell?id=${mine}'`);
  await vm.exec(`docker restart -t 1 $(${SHOPS})`);
  const [, again] = await vm.web([`${vm.patient} http://127.0.0.1:8300/`, `-X POST 'http://127.0.0.1:8300/order?id=${mine}'`]), then = await state(vm);
  if (then.sold.length > 1) wrong.push("A customer had a ticket already. Then the ticket shop was started again, the customer pressed the same button once more, and bought a second one.");
  else if (!again.body.startsWith("Yes")) wrong.push(`A customer had a ticket already. Then the ticket shop was started again, the customer pressed the same button once more, and read: "${again.body.trim().split("\n")[0].slice(0, 80)}".`);
  return wrong;
}

async function friday(vm, dir) {
  let r; const name = fresh();
  await elsewhen({ vm, dir, sleeps: "", after: "true" }, async at => {
    await practice(vm, 200); await at("2026-11-20 10:00:00");
    // After the first thirty tickets, one of our programs falls over. Not by docker kill: Docker would take that for our wish
    const accident = vm.exec(`for i in $(seq 240); do n=$(docker exec organiser cat /data/sold.json | grep -o ${name}- | wc -l); [ $n -ge 30 ] && break; sleep 0.5; done; kill -9 $(docker inspect -f '{{.State.Pid}}' $(${SHOPS} | head -n 1))
      sleep 10; [ -n "$(${SHOPS})" ] || { echo down; docker rm -f still-up-crowd; }`);   // Docker does not start it again, so nobody needs to wait
    try { r = await crowd(vm, { lookers: 400, buyers: 240, seconds: 12, name }); } catch (error) { if (!(await accident).out.startsWith("down")) throw error; }
    await accident;
  });
  if (!r) return { wrong: ["Shortly after ten, the ticket shop fell over, as programs do. It never got up again, and nobody after that has got an answer."] };
  const wrong = accounts(r, 200), failed = r.looked.failed + r.sawErrors;
  return { wrong, failed };
}

export const goals = [
  {
    id: "page", title: "Ten o'clock",
    message: `Wednesday 18 November, 14:00.

INGRID: Sit down, please. We have a new customer. Bjørn and the Broken Umbrellas!

MAJA: THE Broken Umbrellas?!

INGRID: They go on tour, and their tickets are parcels, sent by us, with a small umbrella in each. The sale begins on Friday at ten o'clock. The organiser says that last year, their own website lived for eleven seconds.

MAJA: I have built the ticket shop. It works very well. I have tried it with Jonas: both of us at the same time!

JONAS: I got a ticket!`,
    expressions: { "INGRID: Sit down": "happy", "JONAS: I got": "happy", "MAJA: THE Broken": "shocked", "MAJA: I have built": "proud" },
    goal: `This time you know the day and the hour. sh rehearsal.sh plays the rush in small, as often as you like, and says how it went. ORGANISER.md tells what the computer of the organiser can do, and what not.

First the page with the tour, http://localhost:8300/tour : 300 people open it within a second, and nobody may see an error. The number of tickets on it may be old, but not older than ten seconds.

After a change:  sh system.sh tickets edge`,
    hints: [
      "sh rehearsal.sh 100 0  sends only people who look. What do they see? And what does  docker logs --tail 5 tickets  say about it?",
      "For each person who looks, the shop asks the organiser how many tickets are left. 300 people get the same answer. How often must somebody ask for it?",
      "Remember the answer for two seconds, and give it to all. But in the first moment nobody has it yet, and all ask at once: then one should ask, and the others wait for that same answer.",
      "In tickets/server.mjs you can remember the promise itself:  let page, until = 0; function remembered() { if (Date.now() > until) { until = Date.now() + 2000; page = tour(); page.catch(() => until = 0); } return page; }  And for /tour:  answer(200, await remembered())",
      "Or let nginx do it, in edge/default.conf. Above the server:  proxy_cache_path /tmp/tour keys_zone=tour:1m;  And in it:  location = /tour { proxy_pass http://tickets:3000; proxy_cache tour; proxy_cache_valid 200 2s; proxy_cache_lock on; proxy_cache_lock_timeout 60s; proxy_cache_use_stale updating; }",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const wrong = await page(vm);
      return wrong.length ? { wrong } : { right: "300 people looked, and the organiser hardly noticed. The number on the page is fresh." };
    },
  },
  {
    id: "orders", title: "Only one ticket, please",
    message: `MAJA: The page is fast now! But look at the orders in the rehearsal. Some people get an error, and try again. And some have two tickets.

INGRID: Two? They ordered one!

MAJA: They pressed twice. Everybody presses twice when nothing happens.

INGRID: And who pays for the second one? If I have to call three hundred people on Friday evening, I will give them YOUR number.`,
    expressions: { "INGRID: Two?": "shocked", "INGRID: And who pays": "frustrated", "MAJA: The page is fast": "happy" },
    goal: `Now the orders. 120 customers press "order" within a second, for 100 tickets, and many of them press twice. Each must get an answer at the first try: "Yes!" or "Sold out". It may take a while, but no errors.

Each order number buys one ticket, however often somebody presses. That is also true when the shop was started again in between: whoever has a ticket already reads "Yes!" again. And all 100 are sold.`,
    hints: [
      "Two different troubles. sh rehearsal.sh 0 60  shows both. The first: what does the organiser do with the sixth question at the same time? Who could wait instead of asking?",
      "Let only five questions go out at once, all kinds together, and put the others in a line. A list of those who wait is enough:  if (running >= 5) await new Promise(go => waiting.push(go)); else running++;  And at the end, in finally, call the next one, or else  running--;",
      "The second: the same number, twice at once. As with the page, keep the promise for each order number in a Map. The second press gets the promise of the first one, and so the same answer. If it fails, take it out of the Map.",
      "A Map is empty after a restart. But the organiser remembers all orders: GET /order?id=ID . Ask that first, and only sell when the answer is 404.",
      "async function place(id) { if ((await ask(\"GET\", `/order?id=${id}`)).status === 200) return yes(id); ... sell ... }  and  function order(id) { if (!orders.has(id)) { const promise = place(id); orders.set(id, promise); promise.catch(() => orders.delete(id)); } return orders.get(id); }",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const wrong = await orders(vm);
      return wrong.length ? { wrong } : { right: "120 customers, 100 tickets, and 120 answers. Those who pressed twice have one ticket, and so has the one who pressed again after the restart." };
    },
  },
  {
    id: "friday", title: "Friday",
    message: `INGRID: They have hung up posters in the whole country. On the radio, they say our name every hour.

JONAS: What can still go wrong?

MAJA: Do not say that.

JONAS: I only mean: if one thing falls over on Friday, just one...`,
    expressions: { "INGRID: They have hung": "proud", "JONAS: I only mean": "worried", "MAJA: Do not say": "frustrated" },
    goal: `This check is Friday, ten o'clock: 400 people look, 240 want a ticket, and there are 200. Whoever sees an error tries again, every second, for a minute. And one thing will fall over, shortly after ten: your ticket shop.

At the end, everybody must know whether they have a ticket, and nobody may have two. How many people saw an error on the way is your score. Zero is hard! You can play Friday as often as you like, before it is real.`,
    hints: [
      "Let it fall over yourself, while a rehearsal runs:  kill -9 $(docker inspect -f '{{.State.Pid}}' tickets)  And then:  docker ps -a  What happens? What stands in system.sh for the other two containers, and not for this one?",
      "--restart unless-stopped  for tickets in system.sh, and then:  sh system.sh tickets edge  Is it back a moment after it has fallen? And after that, does each order still count only once? The Map is empty, but the organiser knows.",
      "That is enough to pass. For a better score: people can still look while the shop is away, if nginx shows them the last page:  proxy_cache_use_stale error timeout updating http_500 http_502;  in the location for /tour, where nginx remembers it.",
      "And two shops are better than one, tickets and tickets2, with nginx in front of both. But then two presses can come to two different shops, which know nothing of each other, and together they ask the organiser ten questions at once. That is a puzzle of its own.",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const { wrong, failed } = await friday(vm, dir);
      return wrong.length ? { wrong, failed } : { right: "Friday, ten o'clock and a bit. 200 tickets are sold, once each. The ticket shop fell over in the middle of it, and 40 people know for certain that they have to stay at home.", failed };
    },
  },
];

export const end = `INGRID: Two hundred small umbrellas. We are packing until midnight, and I have ordered pizza.

BJØRN, on a postcard: You lived longer than eleven seconds. We are impressed. Here is a broken umbrella.

What happened: the shop was fine for two people. With hundreds, each of them asked a slow computer that takes only five questions at a time, and the others got an error. Then they pressed again, which made it even more. And an order was only "sell one", so pressing twice was buying twice.

To take with you: find the narrowest place, and protect it. What is the same for all, ask once and remember for a moment. What must be done for each, put in a line: people rather wait than see an error. Give each order a number of its own, so that it can be repeated without harm, because it will be repeated. And before a big day, play it, and let something fall over on purpose. It is much nicer on a Wednesday.`;
export const endExpressions = { "INGRID: Two hundred": "happy" };
