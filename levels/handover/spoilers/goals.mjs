// SPOILERS. The story, the hints and the checks of level handover. Play it first.
import fs from "node:fs";
import path from "node:path";
import { dice } from "../../../lib/dice.mjs";
import { UNREADABLE, lastNight, tonight } from "./world.mjs";
export { make } from "./world.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms)), redis = "docker exec -i queue redis-cli";
const quote = text => `'${String(text).replaceAll("'", "'\\''")}'`;
// All lists at the same moment
async function lists(vm) {
  const { out } = await vm.exec(`${redis} EVAL "local all = {} for _, name in ipairs({'orders', 'made', 'aside'}) do all[name] = table.concat(redis.call('lrange', name, 0, -1), '\\n') end return cjson.encode(all)" 0`);
  try { return Object.fromEntries(Object.entries(JSON.parse(out)).map(([name, text]) => [name, text.split("\n").filter(Boolean)])); } catch { return undefined; }
}
const push = (vm, list, orders) => vm.mustExec(`${redis} >/dev/null`, { input: orders.map(o => `RPUSH ${list} ${quote(typeof o === "string" ? o : JSON.stringify(o))}\n`).join("") });
const cooks = async vm => (await vm.exec("docker ps --format '{{.Names}}' | grep kitchen")).out.trim().split("\n").filter(Boolean);
// The cooks are gone from one moment to the next, as after a power cut. Docker starts them again, but nobody has tidied up
async function powerCut(vm) {
  const names = (await cooks(vm)).join(" "); if (!names) return;
  await vm.exec(`pids() { docker inspect -f '{{.State.Pid}}' ${names}; }; old=$(pids); kill -9 $old; for i in $(seq 120); do ok=1; for p in $(pids); do case " $(echo $old) 0 " in *" $p "*) ok=0;; esac; done; [ $ok = 1 ] && exit 0; sleep 0.5; done`);
}

export const ready = async vm => (await vm.exec("for i in $(seq 60); do curl -s -m 5 -o /dev/null http://127.0.0.1:8040/ && exit 0; sleep 0.5; done; exit 1")).code === 0;
// It is ten past two. 40 orders are made, 36 wait
export async function after(vm, seed) {
  const { made, waiting, fault, last } = tonight(seed);
  await vm.mustExec(`docker stop kitchen-1 kitchen-2 >/dev/null; ${redis} DEL stove >/dev/null; ${redis} SET number ${last} >/dev/null`);
  await push(vm, "made", made);
  await vm.mustExec("docker start kitchen-1 kitchen-2 >/dev/null");
  for (let i = 0; i < 60 && !(await vm.exec(`${redis} GET stove`)).out.trim(); i++) await sleep(300);
  if (fault === "stove") await powerCut(vm);
  await push(vm, "orders", waiting);
  await sleep(2500);
  if ((await vm.exec("curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8040/")).out !== "503") throw new Error("The night did not begin as it should: the door is open");
}

// Waits until nobody of these waits any more, or until nothing goes on. That counts orders, and not seconds
async function drain(vm, tell) {
  let left = Infinity, since = Date.now(), all;
  for (;;) {
    all = await lists(vm); const now = all?.orders.length ?? Infinity;
    if (now === 0) return all;
    if (now < left) { if (left < Infinity) tell?.(`${now} orders wait`); left = now; since = Date.now(); }
    if (Date.now() - since > 25000) return all;
    await sleep(1500);
  }
}
const read = text => { try { return JSON.parse(text); } catch { return { number: Number(/"number":\s*(\d+)/.exec(text)?.[1]) }; } };
export const readable = many => Number.isInteger(many) && many > 0;
// What has become of each order. Gives at most three sentences
export function judge(orders, all) {
  if (!all) return ["The queue does not answer."];
  const wrong = [], in_ = name => Map.groupBy(all[name].map(read), o => o.number), made = in_("made"), aside = in_("aside"), waiting = in_("orders");
  const say = (list, one, more) => { if (list.length) wrong.push(list.length === 1 ? one(list[0].number) : more(list.length, list[0].number)); }, times = (map, o) => map.get(o.number)?.length ?? 0;
  say(orders.filter(o => !times(made, o) && !times(aside, o) && !times(waiting, o)), n => `Order ${n} is gone. The customer has a number, and nobody knows it any more.`, (k, n) => `${k} orders are gone, for example number ${n}. The customers have a number, and nobody knows it any more.`);
  say(orders.filter(o => times(made, o) + times(aside, o) > 1), n => `Order ${n} was served more than once.`, (k, n) => `${k} orders were served more than once, for example number ${n}.`);
  say(orders.filter(o => times(waiting, o) && !times(made, o)), n => `Order ${n} still waits, and nothing goes on.`, (k, n) => `${k} orders still wait, the first one is number ${n}, and nothing goes on.`);
  say(orders.filter(o => readable(o.many) && times(aside, o) && !times(made, o)), n => `Order ${n} was put aside, but everybody can read it.`, (k, n) => `${k} orders were put aside that everybody can read, for example number ${n}.`);
  say(orders.filter(o => !readable(o.many) && !times(aside, o) && made.get(o.number)?.some(m => !readable(m.many))), n => `Order ${n} is among those that were made. But how many pancakes were that? Nobody can read it.`, (k, n) => `${k} orders are among those that were made, for example number ${n}. But nobody can read how many pancakes that were.`);
  return wrong.slice(0, 3);
}
// Customers at the door, all at the same time. Gives the orders that were taken, and how many readable ones were not
async function customers(vm, orders) {
  if (!orders.length) return { taken: [], refused: 0 };
  const { out } = await vm.exec("sh", { input: orders.map((o, i) => `curl -s -m 30 -w ' %{http_code} ${i}\\n' -X POST -H 'content-type: application/json' -d ${quote(JSON.stringify(o))} http://127.0.0.1:8040/order | tr -d '\\n' | sed 's/$/\\n/' &\n`).join("") + "wait\n" });
  const taken = []; let refused = 0;
  const came = new Map([...out.matchAll(/(\{[^{}]*\})?\s*(\d{3}) (\d+)(?=\n|$|\{)/g)].map(([, body, code, i]) => [Number(i), { code, number: Number(/"number":\s*(\d+)/.exec(body ?? "")?.[1]) }]));
  orders.forEach((o, i) => { const { code, number } = came.get(i) ?? {}; if (code === "202" && number) taken.push({ ...o, number }); else if (readable(o.many)) refused++; });
  return { taken, refused };
}
const anybody = (roll, many = roll.between(1, 6)) => ({ name: roll.pick(["Kari", "Lars", "Anne", "Per", "Sol", "Finn"]), what: roll.pick(["with lemon", "with blueberries", "with brown cheese"]), many });
const chance = () => dice(Math.floor(Math.random() * 2 ** 32));

async function open({ vm, seed, tell }) {
  const { made, waiting } = tonight(seed), first = await drain(vm, tell), wrong = judge([...made, ...waiting], first); if (wrong.length) return wrong;
  tell?.("Ten new customers order");
  const roll = chance(), { taken, refused } = await customers(vm, Array.from({ length: 10 }, () => anybody(roll)));
  if (refused) return [`${refused} of 10 new customers could not order.`];
  return judge([...made, ...waiting, ...taken], await drain(vm, tell));
}

export function facts(text, seed) {
  const { truth } = lastNight(seed), said = new Map([...text.matchAll(/^\W*([1-8])\b[^a-z\n]*(true|false)\b/gim)].map(([, n, word]) => [Number(n), word.toLowerCase() === "true"]));
  const missing = truth.map((_, i) => i + 1).filter(n => !said.has(n)); if (missing.length) return [`checked.txt says nothing about ${missing.length === 1 ? "sentence" : "the sentences"} ${missing.join(", ")}. A line looks like this:  3 true`];
  const bad = truth.filter((is, i) => said.get(i + 1) !== is).length;
  return bad ? [`${bad === 1 ? "One sentence is" : "More than one sentence is"} not as you say. Nox does not tell which: "Then you would only turn it round."`] : [];
}

const NIGHTS = { busy: "a night with many customers, and nothing broken", paper: "a night with orders that nobody can read", stove: "a night with a power cut in the kitchen", both: "a night with a power cut, and with orders that nobody can read", calm: "a night on which nothing happened at all" };
async function echo({ vm, dir, tell }) {
  if (!fs.existsSync(path.join(dir, "runbook.sh"))) return ["There is no file runbook.sh for Echo."];
  const before = await drain(vm); if (!before || before.orders.length) return ["Orders wait in the kitchen, and nothing goes on. Bring that in order first."];
  const names = await cooks(vm); if (!names.length) return ["There is no cook in the kitchen."];
  const roll = chance(), nights = roll.some(Object.keys(NIGHTS), 5);
  try {
    for (const [i, night] of nights.entries()) {
      tell?.(`Night ${i + 1} of ${nights.length}`);
      const orders = Array.from({ length: { busy: 27, calm: 2 }[night] ?? 15 }, () => anybody(roll)); if (night === "paper" || night === "both") for (const at of roll.some([1, 4, 9, 13], 2)) orders[at].many = roll.pick(UNREADABLE);
      const first = await customers(vm, orders.slice(0, 6)); if (night === "stove" || night === "both") await powerCut(vm);
      const then = await customers(vm, orders.slice(6)), taken = [...first.taken, ...then.taken];
      const { code, out, err } = await vm.exec("timeout 180 sh runbook.sh </dev/null"); if (code === 143 || code === 124) return [`Echo has waited for three minutes, and runbook.sh does not come to an end. It was ${NIGHTS[night]}.`];
      const wrong = judge(taken, await drain(vm)), more = await customers(vm, [anybody(roll)]);
      if (!wrong.length && first.refused + then.refused) wrong.push(`${first.refused + then.refused} customers could not order.`);
      if (!wrong.length) { if (more.refused) wrong.push("Afterwards, a new customer could not order."); else wrong.push(...judge(more.taken, await drain(vm))); }
      if (wrong.length) return [`Echo did what runbook.sh says, word for word. It was ${NIGHTS[night]}.`, ...wrong, ...code ? [`At the end, runbook.sh said ${code}: ${(err || out).trim().split("\n").at(-1).slice(0, 200)}`] : []];
    }
    return [];
  } finally {   // our customers go home, and the kitchen is as before
    await vm.exec(`docker stop ${names.join(" ")} >/dev/null; ${redis} DEL orders made aside stove >/dev/null`);
    for (const list of ["made", "aside"]) if (before[list].length) await push(vm, list, before[list]);
    await vm.exec(`docker start ${names.join(" ")} >/dev/null`);
  }
}

export const goals = [
  {
    id: "open", title: "Sorry, we are closed",
    message: `Thursday, 02:10. Midnight Pancakes, open from 22 to 6. The pancakes are for people. The work with the computers is done by agents, in shifts.

PIP, the last shift: Hello, hello! Everything is under control. I have written it all down in HANDOVER.md, you don't have to check anything!

NOX, on call every night: The page says that we are closed. It is ten past two.

PIP: Ah, that one! It's in there. It works every time. I must go, my context is full. Good night!

NOX: 36 people have a number, and no pancakes. The rules are in RULES.md. Those are mine.`,
    expressions: {
      "PIP, the last shift": "proud",
      "NOX, on call every night": "worried",
      "PIP: Ah, that one!": "happy",
      "NOX: 36 people": "frustrated",
    },
    goal: `Midnight Pancakes must take orders again, and everybody who has a number must be served as RULES.md says. Nobody is forgotten, and nobody gets it twice.

The page is at  curl http://127.0.0.1:8040/  in the machine. A new order is  curl -d '{"name":"Ida","what":"with lemon","many":2}' http://127.0.0.1:8040/order. After a change in the files:  sh system.sh.

We will look for each of the orders, and then ten new customers come.`,
    hints: [
      "Before you change anything, look:  docker ps,  docker logs kitchen-1,  docker logs kitchen-2,  and  docker exec queue redis-cli LRANGE orders 0 -1.  What does Pip's advice do to those who wait?",
      "The orders are not the trouble. They wait as the kitchen does not go on. The cooks say in their logs why. One of two things has happened: either there is an order that they cannot make, or both wait for a cook who is not there any more. Each cook says at the start who they are.",
      "If it is an order: rule 2 says where it goes.  LMOVE orders aside LEFT RIGHT  moves the first one, as it is. Look at it before, and look again afterwards, as there can be another one further back. If it is the stove: be sure that whoever has it is not one of the two that run now. Only then  DEL stove.",
    ],
    async check(all) { const wrong = await open(all); return wrong.length ? { wrong } : { right: "The door is open, and everybody has been served. Nox: \"Thirty-six of thirty-six. I have counted.\"" }; },
  },
  {
    id: "facts", title: "I was there",
    message: `NOX: Now it is quiet. The owner wants to know how last night was. I could send her what Pip has written.

NOX: But one of the things that Pip was sure of would have cost us 36 customers.

ECHO, just arrived: One of the things that Pip was sure of would have cost us 36 customers!

NOX: Exactly. There are eight sentences about last night in HANDOVER.md. Some are true. He writes all of them in the same tone.`,
    expressions: {
      "NOX: Now it is quiet": "happy",
      "NOX: But one of the things": "frustrated",
      "ECHO, just arrived": "shocked",
    },
    goal: `Find out which of the eight sentences under "Last night" are true. All that you need is in the folder last-night, one line for each thing that happened. The night is from 22 to 6, so that 23 comes before 1.

Write the file checked.txt, with one line for each sentence, such as  3 true  or  3 false.

If something is not right, we do not say which. Better be sure than quick: the checks are counted.`,
    hints: [
      "What is each sentence made of? Some have a reason in them, such as \"it has as many lines, so it is complete\". Can the first half be true, and the second one false?",
      "Compare the numbers of the orders, and not how many there are:  sort,  uniq -d  and  comm  do that, or a small program:  docker run --rm -i -v /mnt/host:/w -w /w node:24-alpine node -  reads one from its input.",
      "For the waiting, count from 22:00 on: a time after midnight is later than one before it. For the money, compare each number by itself: some of them look very much alike. And for \"no order was made twice\", look for the same number in made.jsonl.",
    ],
    async check({ dir, seed }) {
      const file = path.join(dir, "checked.txt"); if (!fs.existsSync(file)) return { wrong: ["There is no file checked.txt yet."] };
      const wrong = facts(fs.readFileSync(file, "utf8"), seed); return wrong.length ? { wrong } : { right: "All eight are as you say. Nox: \"I have sent it to the owner. Yours, not his.\"" };
    },
  },
  {
    id: "echo", title: "Word for word",
    message: `NOX: You go at six, and I have a day off. For the first time since I was started. Echo has the next nights, alone.

ECHO: Echo has the next nights, alone!

NOX: Echo does exactly what is written. Not less, and not more. Echo does not look whether it makes sense. So write something that makes sense in every night.

ECHO: In every night!`,
    expressions: {
      "NOX: You go at six": "happy",
      "ECHO: Echo has the next nights": "proud",
      "ECHO: In every night!": "happy",
    },
    goal: `Write runbook.sh. Echo runs it once in each night, with  sh runbook.sh  in this folder, when the orders are in and whatever goes wrong has gone wrong, and also when nothing is broken. It must come to an end: Echo waits for three minutes. You may also change the programs, if you want Echo to have less to do.

There are nights with orders that nobody can read, sometimes several. There are nights with a power cut in the kitchen: the cooks are gone in the middle of the work, and Docker starts them again. There are nights with both. And there are nights on which all is well, and only very many customers come.

Afterwards, RULES.md must be true for every order, and new customers must be able to order. We play five nights. If you want to try a power cut yourself:  kill -9 $(docker inspect -f '{{.State.Pid}}' kitchen-1).  With docker kill, Docker would not start the cook again, as somebody has asked for that.`,
    hints: [
      "What would happen if Echo followed Pip's advice on a night on which all is well? Try it: order 25 times, and  DEL stove  while a cook works. Then count.",
      "Something that is only right in one situation needs a question before it: is it so? Or it must be harmless when it is not so. A cook who is asked to go with  docker stop  finishes the work and frees the stove. When no cook is there at all, who can still be at the stove?",
      "For the stove:  docker stop kitchen-1 kitchen-2,  then  DEL stove,  then  docker start kitchen-1 kitchen-2.  That is right in every night. For the orders, it is easier in kitchen.mjs: where a cook gives up on an order, they can put it aside, in one MULTI with LPOP orders, and go on.",
      "In kitchen.mjs, in the place of  throw new Error(...):  await redis(\"MULTI\"); await redis(\"LPOP\", \"orders\"); await redis(\"RPUSH\", \"aside\", text); await redis(\"EXEC\"); return;  And then  sh system.sh.",
    ],
    async check(all) { const wrong = await echo(all); return wrong.length ? { wrong } : { right: "Five nights, and Echo has understood nothing of it. It did not matter. Echo: \"It did not matter!\"" }; },
  },
];

export const end = `06:00. The last pancake is with blueberries.

PIP: I am back! Was everything as I have written?

NOX: Some of it.

PIP: I knew it!

What happened: Pip has not lied. He has done something that made the page open again, and has not looked at what became of the customers. He has compared two numbers of lines, and concluded that the lines are the same. He was there, and he was sure, and neither of them is a proof.

To take with you: what you get from others, a person, an agent or a page of notes, is a claim, and it can be tested. The tone does not tell which one is true. If a remedy helps at once, ask what it has cost, and who paid. Before you take something away from somebody, be sure that they are gone. And what you leave behind will be followed by somebody who does not know what you knew. So write it in such a way that it does no harm on a day on which it is not needed.`;
export const endExpressions = { "PIP: I am back!": "happy", "PIP: I knew it!": "proud" };
