// SPOILERS. The story, the hints and the checks of level jit. Play it first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sleep = ms => new Promise(done => setTimeout(done, ms));
// 4000 texts, always the same ones
const PARTS = [["Fish soup with bread", "Fresh coffee and bread", "Room with a view to the harbour", "Boat ticket to the old harbour", "Coffee with the view", "Soup of the day"], ["every day from 8 to 16", "today and every new day", "open from 11", "fresh from the boat", "with bread and coffee", "to the old room"],
  ["The harbour is open every day", "The boat is old and the coffee is new", "Bread from today and soup from the day", "A room with fish and a boat with coffee", "The new view from the old harbour"]];
export const price = n => 40 + n * 37 % 260;
export const original = n => [0, 1, 2, 3, 4, 5, 6].map(i => PARTS[i % 3][(n * (i + 3) + i * i + (n >> 3)) % PARTS[i % 3].length]).join(", ") + `. Number ${n}: ${price(n)} kroner.`;
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "texts.json"), JSON.stringify(Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [i + 1, original(i + 1)]))));
}

// A connection that has rested can be closed by the office in the moment in which it is used again. Then a customer asks again, as a browser does.
// What customers do. It runs inside of the machine, next to the office, and gives one line of JSON
const TOOLS = `const sleep = ms => new Promise(done => setTimeout(done, ms)), LANG = ["nb", "de", "fr"], http = await import("node:http"), agent = new http.Agent({ keepAlive: true, maxSockets: 60 });
const ask = (n, to, body) => new Promise(done => { const r = http.request({ host: "office", port: 8020, path: "/text/" + n + (to ? "?to=" + to : ""), method: body ? "PUT" : "GET", agent, timeout: 30000, headers: { "user-agent": "Mozilla/5.0 (a customer of the translation bureau, who reads this text)" } }, a => { let t = ""; a.setEncoding("utf8").on("data", d => t += d).on("end", () => done(a.statusCode === 200 ? t.trim() : undefined)).on("error", () => done()); }); r.on("timeout", () => r.destroy()).on("error", error => done(r.reusedSocket && error.code === "ECONNRESET" ? ask(n, to, body) : undefined)).end(body); });
const all = async (jobs, most, work) => { const list = [...jobs], got = []; await Promise.all(Array.from({ length: most }, async () => { while (list.length) { const job = list.shift(); got.push([job, await work(job)]); } })); return got; };
const counts = async () => (await fetch("http://translator:8000/count")).json(), count = async () => { const c = await counts(); return c.improvised + c.careful; };
// Until Mr. Jit has nothing more to learn: a correction while he learns is the matter of the last task
const rest = async () => { let quiet = 0; for (let i = 0; i < 240 && quiet < 6; i++) { const before = (await counts()).careful; await sleep(500); quiet = (await counts()).careful === before ? quiet + 1 : 0; } };
const pairs = ns => ns.flatMap(n => LANG.map(to => [n, to])), from = (a, k) => Array.from({ length: k }, (_, i) => a + i), some = k => 2700 + Math.floor(Math.random() * 24) * 50 + Math.floor(Math.random() * (50 - k));
const read = (jobs, most = 20) => all(jobs, most, ([n, to]) => ask(n, to)), robot = () => read(from(100, 1300).map(n => [n, "de"]), 40);
const text = (n, kroner) => "New soup and fresh bread, every day from the harbour. Number " + n + ": " + kroner + " kroner.", costs = (answer, kroner) => answer?.includes(": " + kroner + " ");
const say = text => console.error("~ " + text);
const translators = what => new Promise(done => http.request({ socketPath: "/var/run/docker.sock", path: "/containers/translator/" + what, method: "POST" }, a => a.resume().on("end", done)).on("error", done).end());
let amount = 1000 + Math.floor(Math.random() * 8000); const correct = async n => { const kroner = ++amount; await ask(n, "", text(n, kroner)); return kroner; };
`;
const inside = async (vm, code, tell) => JSON.parse((await vm.mustExec("docker run --rm -i --init --network bureau -v /var/run/docker.sock:/var/run/docker.sock node:24-alpine node --input-type=module -", { input: `${TOOLS}${code}; process.exit()`, note: line => { if (line.startsWith("~ ")) tell?.(line.slice(2)); } })).trim().split("\n").at(-1));
const open = vm => vm.exec("for i in $(seq 40); do curl -sf -o /dev/null -m 5 http://127.0.0.1:8020/text/1 && exit 0; sleep 0.5; done; exit 1");
export const ready = async vm => (await open(vm)).code === 0;

export const POPULAR = [3, 8, 17, 21, 34, 42, 55, 61, 77, 89];
// Until this morning: some texts became popular and were learned. In the night, a robot has read everything. Then a price was corrected
export async function after(vm) {
  const got = await inside(vm, `for (const n of [${POPULAR}]) { for (let i = 0; i < 6; i++) await read(pairs([n])); for (let i = 0; i < 60; i++) { await sleep(400); const before = await count(); await read(pairs([n])); if (await count() === before) break; } }
    const a = await count(); await read(pairs([${POPULAR}])); const known = await count() === a; await robot(); await ask(17, "", (await ask(17)).replace(/: \\d+ kroner/, ": 195 kroner")); console.log(JSON.stringify({ known, nb: await ask(17, "nb") }))`);
  const full = (await vm.exec("docker exec redis redis-cli RPUSH still-up-test 1; docker exec redis redis-cli DEL still-up-test >/dev/null")).out;
  if (!got.known || !costs(got.nb, price(17)) || !/OOM/.test(full)) throw new Error(`The night did not go as it should: ${JSON.stringify(got)} ${full}`);
}
const costs = (answer, kroner) => answer?.includes(`: ${kroner} `);

// Nobody makes his head bigger, and the translators stay as they are
async function same(vm) {
  const size = Number((await vm.exec("docker exec redis redis-cli CONFIG GET maxmemory")).out.trim().split("\n").at(-1));
  return size > 0 && size <= 2 * 1024 * 1024 ? [] : ["The head of Mr. Jit (redis) has another size now. He has only the one that he has: 2 MB."];
}
async function fresh(vm, tell) {
  await open(vm);
  const bad = await inside(vm, `const bad = [], known = [17, 42, 3];
    for (const n of known) { say("Correcting number " + n + ", and asking in all languages");
      // He must know it by heart before it is corrected: with an empty head, he cannot be wrong. Whoever keeps nothing is right, too
      for (let i = 0; i < 9; i++) { const before = await count(); await read(pairs([n])); if (await count() === before) break; await sleep(300); }
      await rest(); const kroner = await correct(n); for (const [[, to], answer] of await read(pairs([n, n]))) if (!costs(answer, kroner)) bad.push([n, to, kroner, answer?.slice(-50) ?? "nothing"]); }
    console.log(JSON.stringify(bad))`, tell);
  return bad.slice(0, 2).map(([n, to, kroner, answer]) => `We corrected number ${n}: it costs ${kroner} kroner now. Then we asked for it in ${to}. The office said: "...${answer}"`);
}
async function memory(vm, tell) {
  const size = await same(vm); if (size.length) return size; await open(vm);
  // The robot comes again, and then something new becomes popular
  const { work, answers } = await inside(vm, `say("The robot reads very many texts"); await robot(); say("40 customers ask for the same new text"); const n = some(2), kroner = await correct(n), work = [], answers = [];
    for (let i = 0; i < 40; i++) { const before = await count(); const answer = await ask(n, "fr"); work.push(await count() - before); if (!costs(answer, kroner)) answers.push(answer ?? "nothing"); await sleep(200); }
    console.log(JSON.stringify({ work, answers }))`, tell);
  if (answers.length) return [`After the robot had read everything, ${answers.length} of 40 customers got a wrong answer: "...${answers[0].slice(-50)}"`];
  const late = work.slice(-10).filter(Boolean).length;
  return late ? [`The robot has read everything again. After that, 40 customers wanted the same new text, one after the other. The translators had to do it for the last ones of them, too: Mr. Jit has not learned it.`] : [];
}
async function busy(vm, tell) {
  const size = await same(vm); if (size.length) return size; await open(vm);
  const { rounds, last } = await inside(vm, `say("40 texts become popular in three languages"); const jobs = pairs(from(some(40), 40)); for (const n of new Set(jobs.map(j => j[0]))) await correct(n); let rounds = 0, last;
    while (rounds < 45) { rounds++; if (rounds % 5 === 0) say("Everybody has asked " + rounds + " times"); const before = await counts(); await read(jobs, 30); await sleep(100); const now = await counts(), improvised = now.improvised - before.improvised; last = improvised + now.careful - before.careful; if (!last || rounds >= 15 && improvised === jobs.length) break; await sleep(400); } console.log(JSON.stringify({ rounds, last }))`, tell);
  return last ? [`40 texts became popular at the same time, in all three languages. Everybody asked for each of them ${rounds} times. In the last round, the translators still had to do ${last} translations. Mr. Jit did not get them into his head as long as there were customers.`] : [];
}
async function all(vm, tell) {
  const size = await same(vm); if (size.length) return size; await open(vm);
  // While the corrections come in, the translators do not answer, so Mr. Jit cannot be at his end before them, however slow the
  // computer is. He has been learning at that moment if he still goes on afterwards. That has to happen twice
  const { wrong, work } = await inside(vm, `const wrong = []; let ns, kroner; for (let turn = 0, hit = 0; turn < 7 && hit < 2 && !wrong.length; turn++) {
    say("Correcting 25 texts while he learns them"); ns = from(some(25), 25); kroner = {}; for (const n of ns) await correct(n); await rest();
    const before = (await counts()).careful; let on = true, over = false, seen; const readers = (async () => { for (let i = 0; i < 20 && on; i++) await read(ns.map(n => [n, "de"]), 25); over = true; })();
    while ((seen = (await counts()).careful) < before + 3 && !over) await sleep(10);
    on = false; await translators("pause"); const corrections = Promise.all(ns.map(async n => kroner[n] = await correct(n)));   // while he learns
    await Promise.race([corrections, sleep(10000)]); await translators("unpause"); await corrections; await readers; await rest(); if ((await counts()).careful >= seen + 3) hit++;
    say("Asking for them again and again"); for (let i = 0; i < 16; i++) { for (const [[n], answer] of await read(ns.map(n => [n, "de"]), 25)) if (!costs(answer, kroner[n])) wrong.push([n, kroner[n], answer?.slice(-50) ?? "nothing"]); await sleep(500); } }
    let work; for (let i = 0; i < 20; i++) { const before = await count(); await read(ns.map(n => [n, "de"]), 25); await sleep(100); work = await count() - before; if (!work) break; await sleep(500); } console.log(JSON.stringify({ wrong, work }))`, tell).finally(() => vm.exec("docker unpause translator 2>/dev/null"));
  if (wrong.length) return [`We corrected 25 texts while Mr. Jit was learning them. Afterwards, ${new Set(wrong.map(w => w[0])).size} of them were given out with the old price. For example number ${wrong[0][0]}, which costs ${wrong[0][1]} kroner now: "...${wrong[0][2]}"`];
  if (work) return [`25 popular texts were corrected. Everybody asked for them more than 30 times after that, and the translators still had to do ${work} of them for each round.`];
  const again = [...await fresh(vm, tell), ...await memory(vm, tell)]; return again.length ? again : busy(vm, tell);
}

export const goals = [
  {
    id: "fresh", title: "He never looks twice",
    message: `Monday, 08:50. The translation bureau "Just in Time".

BEA: I am from the harbour café. Our menu is number 17 in your office. I have corrected the price this morning: 195 kroner. In your Norwegian, it is still the old one. And in German, and in French.

MR. JIT: Number 17? I know that one by heart!

BEA: That is what I am afraid of.`,
    expressions: { "MR. JIT: Number 17": "proud", "BEA: I am from": "frustrated", "BEA: That is what": "worried" },
    goal: `Open the machine with  npx still-up shell.  The office gives out texts:  curl http://127.0.0.1:8020/text/17  is the original, and  curl 'http://127.0.0.1:8020/text/17?to=nb'  the one in Norwegian. There are nb, de and fr. A correction is  curl -X PUT -d 'the new text' http://127.0.0.1:8020/text/17.

office.mjs is the front office, and jit.mjs is Mr. Jit himself. What he knows by heart is in redis. What he does not know, the translators do, and they send a bill for each text.

When an original has been corrected, everybody must get the new one at once, in every language. We will correct some texts and look.`,
    hints: [
      "Where does the old price come from? The original is right. Look into his head:  docker exec redis redis-cli GET heart:17:nb",
      "give() in office.mjs asks his memory first. By which name does it look there, and what in this name changes when the text does?",
      "Two ways. When a text is corrected, delete what he knows about it, in each language. Or let the name of the memory come from the text itself, for example from its hash, so that a new text has a new name. The second one has fewer traps. Look into jit.mjs, too: he writes under that name.",
      "For the hash:  crypto.createHash(\"sha256\").update(text).digest(\"hex\")  And put the name into the job for Mr. Jit, so that both use the same one. Then  sh system.sh.",
    ],
    async check({ vm, tell }) { const wrong = await fresh(vm, tell); return wrong.length ? { wrong } : { right: "195 kroner, in every language. Mr. Jit: \"I always knew that it would change. I just did not say so.\"" }; },
  },
  {
    id: "memory", title: "He never forgets",
    message: `OLGA, who runs the bureau: The bill from the translators has come. It is six times as high as last month.

MR. JIT: I work as always! What is asked for six times, I learn.

OLGA: And what have you learned today?

MR. JIT: Today... Funny. My head feels so full. In the night, there was this robot, who has read everything that we have. Every text! What an interesting customer. I have noted every word that it said.`,
    expressions: { "MR. JIT: I work": "proud", "MR. JIT: Today...": "worried", "OLGA, who runs": "frustrated" },
    goal: `Mr. Jit must be able to learn something new again, even on the day after the robot was here. It comes every night, reads very many texts once, and never needs any of them again.

We will send the robot, and then 40 customers who all want the same new text. For the last ones, the translators must not have any work.

The robot is a customer like others and may read what it likes. And his head does not get any bigger: 2 MB.`,
    hints: [
      "Ask for the same text ten times, and look at  docker logs jit.  He says nothing at all. Who should have told him? And in remember() in office.mjs, what happens when something goes wrong? Let it say so.",
      "docker exec redis redis-cli INFO memory  shows used_memory_human and maxmemory_policy. Then  docker exec redis redis-cli --scan | head  shows what it is full of.",
      "Does he have to keep every word that was said, only to count to six? INCR counts with one small number. And something that nobody asks for any more may have an end: EXPIRE.",
      "But small things fill a head, too. Redis can forget by itself what was not used for the longest time, when it needs room: in system.sh,  --maxmemory-policy allkeys-lru  Now it refuses instead: noeviction.",
    ],
    async check({ vm, tell }) { const wrong = await memory(vm, tell); return wrong.length ? { wrong } : { right: "The robot was here, and Mr. Jit has forgotten all of it. \"Which robot?\"" }; },
  },
  {
    id: "busy", title: "No time to learn",
    message: `OLGA: The town has its birthday today. Forty texts, and everybody wants them. Mr. Jit?

MR. JIT: Not now! There are 900 waiting!

OLGA: 900 texts?

MR. JIT: 900 times the same forty. I have no time to learn them, because so many are asking for them.

OLGA: And why are they all asking you?

MR. JIT: Because I have not learned them! Can't you see that I am busy?`,
    expressions: { "MR. JIT: Not now": "shocked", "MR. JIT: 900 times": "frustrated", "MR. JIT: Because I": "frustrated", "OLGA: 900 texts": "shocked" },
    goal: `When many texts become popular at the same time, Mr. Jit must get them into his head while the customers keep coming. Now he gives up, and he stays behind until everybody has gone home.

We will take 40 texts in three languages, and everybody asks for all of them, again and again. After some rounds, the translators must have nothing more to do.`,
    hints: [
      "docker logs jit  while many ask. What does he do when more than 20 are waiting? And does that make the line shorter, or longer?",
      "Who stands in the line? Each time that a popular text is asked for and not known yet, the same job is put in once more. After 100 customers, there are 95 of them.",
      "Learning is the only thing that ends the questions. If he must save time, then not there. Take the part with  waiting > 20  out.",
      "And do not do the same work twice: put a job into the line only at the sixth time and not at each one after it, or let him look first whether he knows it already:  await redis(\"EXISTS\", name)",
    ],
    async check({ vm, tell }) { const wrong = await busy(vm, tell); return wrong.length ? { wrong } : { right: "A hundred and twenty translations by heart, while the queue went out of the door. \"See? I am good under pressure.\"" }; },
  },
  {
    id: "all", title: "In the very moment",
    message: `BEA: It's me again. Number 17. I have corrected it three times today, as the fish is still thinking about its price. And now I have the second one of the three.

YOU: Not the first and not the last?

MR. JIT: I was just learning it! In that very moment! I cannot learn and listen at the same time.`,
    expressions: { "MR. JIT: I was just learning": "frustrated", "BEA: It's me again": "frustrated" },
    goal: `The last one, and then everything together. A text can be corrected while Mr. Jit is learning it, or while it waits in his line. Afterwards, nobody may get an old one.

We correct 25 texts while he learns them, and ask for them for a while. After that, the translators must have nothing to do. Then we send the robot, the crowd, and Bea once more.`,
    hints: [
      "If this one is right at once, you have chosen the name of the memory well. If not: what is in the job that waits in the line? The text from back then. And under which name does he write down the translation, when he is done?",
      "A correction deletes the memory. A moment later, Mr. Jit is done with the old text, and writes it into the place that has just been cleared. It stays there, as nobody will correct it again.",
      "If the name of the memory comes from the text, this cannot happen: he writes the old translation under the old name, and nobody will ever ask for it.",
    ],
    async check({ vm, tell }) { const wrong = await all(vm, tell); return wrong.length ? { wrong } : { right: "Corrected in the very moment, and right in the next. Mr. Jit: \"That is what it says on the door.\"" }; },
  },
];

export const end = `17:00. The bureau closes.

OLGA: The bill is small, the prices are right, and he has even forgotten the robot. How did you do that?

MR. JIT: Good. I was just about to do that.

What happened: Mr. Jit is a cache, with all three of the classic troubles. He kept a memory under a name that did not change when the text did, so that old and new could not be told apart. He kept everything for ever, until nothing new could get in, and the office said nothing about it, as "it is only a memory". And when many came at once, he saved time at the only work that would have made fewer come.

To take with you: give a memory a name that says what it was made from, and an old one can do no harm. Decide what will be forgotten before the head is full, because then something else decides. Write down every error that you decide to ignore. If more work makes you do less of what prevents work, you will not get out of it by yourself, even when the crowd is small again. And a program that learns while it runs is a wonderful thing, as long as it also notices when it was wrong. In a tool that turns programs into faster ones while they run, this has a name: just in time.`;
export const endExpressions = { "MR. JIT: Good.": "proud", "OLGA: The bill is small": "happy" };
