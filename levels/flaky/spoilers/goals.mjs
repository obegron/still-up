// SPOILERS. The story, the hints and the checks of level flaky. Play it first.
// A level about luck, but no verdict depends on it: we change the surroundings, or the shop, so that each fault shows every time.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const at = name => fileURLToPath(new URL(name, import.meta.url)), folder = name => Object.fromEntries(fs.readdirSync(at(name)).map(file => [file, fs.readFileSync(path.join(at(name), file), "utf8")]));
export const OLD = { shop: folder("../files/shop"), test: folder("../files/test") }, GOOD = { shop: folder("good/shop"), test: folder("good/test") };
const TOOLS = Object.fromEntries(["around.mjs", "others.mjs"].map(name => [name, fs.readFileSync(at(`../files/${name}`), "utf8")]));

// The old tests. On a slow computer, a second is not enough for other customers: here, the test for the coupon waits until each of them has
// ordered three more times
const PATIENT = { ...OLD.test, "coupon.test.mjs": OLD.test["coupon.test.mjs"].replace("  await sleep(1000);\n", `  await sleep(1000);
  if (process.env.OTHERS) for (const who of ["other-1", "other-2"]) {
    const newest = async () => Math.max(0, ...(await call("GET", "/orders?customer=" + who)).body.map(o => o.id));
    for (let i = 0, more = 0, last = await newest(); i < 300 && more < 3; i++) { await sleep(100); const id = await newest(); if (id > last) { more++; last = id; } }
  }
`) };

// The good shop, with one fault in it
const change = (...pairs) => { let api = GOOD.shop["api.mjs"]; for (const [from, to] of pairs) { if (api.split(from).length !== 2) throw new Error(`the good shop has no ${from}`); api = api.replace(from, () => to); } return { ...GOOD.shop, "api.mjs": api }; };
const COUNT = `if (coupon && !db.prepare("update coupons set left_over = left_over - 1 where code = ? and left_over > 0").run(coupon).changes) throw new Error("this coupon is used up");`;
export const FAULTY = {
  "never sends a mail": change(["fs.writeFileSync(`/data/queue/${id}`, \"\");", ""]),
  "delivers on the same day": change(["day.setDate(day.getDate() + 1);", ""]),
  "shows the oldest order first": change(["order by id desc", "order by id"]),
  "does not count the coupons": change([COUNT, ""]),
  "gives away too many coupons when two customers order at the same moment": change([COUNT, `if (coupon) db.prepare("update coupons set left_over = ? where code = ?").run(left - 1, coupon);`],
    ["if (coupon) await tellTheOffice(coupon);", `let left; if (coupon) { left = db.prepare("select left_over from coupons where code = ?").get(coupon)?.left_over ?? 0; if (left < 1) throw new Error("this coupon is used up"); await tellTheOffice(coupon); }`]),
};
const top = "// Tells the advertising office";
export const FOR_CI = {
  late: change([top, `await sleep(7000);   // opens late today\n${top}`]),
  broken: FAULTY["delivers on the same day"],
  // Shows the oldest order first in the first run, in the third, and so on
  unstable: change([top, `const count = "/work/shop/.runs", runs = fs.existsSync(count) ? Number(fs.readFileSync(count, "utf8")) + 1 : 1; fs.writeFileSync(count, String(runs));\n${top}`], ["\"select id, flower, delivery from orders where customer = ? order by id desc limit 10\"", "`select id, flower, delivery from orders where customer = ? order by id ${runs % 2 ? \"\" : \"desc\"} limit 10`"]),
};

// Our own inside.sh, which waits until the shop is open
const INSIDE = `mkdir -p /data; export NODE_OPTIONS="--import /work/around.mjs --disable-warning=ExperimentalWarning" TZ=Europe/Oslo
node shop/mailer.mjs > /data/mailer.log 2>&1 &
node shop/api.mjs > /data/api.log 2>&1 &
n=0; until wget -T 5 -qO /dev/null http://127.0.0.1:3000/ 2>/dev/null; do n=$((n + 1)); [ $n -lt 100 ] || { echo "NOT OPEN"; tail -n 4 /data/api.log; exit 1; }; sleep 0.3; done
[ -z "$OTHERS" ] || node others.mjs &
export TZ=UTC; unset SLOW STILL
timeout 300 node --test --test-concurrency=6 $HOW --test-reporter=tap test/"$1"*.test.mjs; code=$?; [ $code != 143 ] || echo "TOO LONG"; exit $code
`;
const HERE = "/tmp/still-up-flaky", FAST = "--test-isolation=none";
const write = (dir, files) => `mkdir -p ${dir}\n${Object.entries(files).map(([name, text]) => `cat > ${dir}/${name} <<'END_OF_THIS_FILE'\n${text}${text.endsWith("\n") ? "" : "\n"}END_OF_THIS_FILE\n`).join("")}`;
const tidy = vm => vm.exec(`docker rm -f $(docker ps -aq --filter name=still-up-flaky) >/dev/null 2>&1; rm -rf ${HERE}; mkdir -p ${HERE}`);
let runs = 0;
// Puts together a shop and tests, where "yours" is what the player has, and runs the tests once, in a container of their own
async function run(vm, { shop, test, name = "", around = "", how = "" }) {
  const id = ++runs, dir = `${HERE}/${id}`, put = (what, files) => files === "yours" ? `cp -r /mnt/host/${what} ${dir}/${what}\n` : write(`${dir}/${what}`, files);
  const { code, out, err } = await vm.exec("sh", { input: `${write(dir, { ...TOOLS, "inside.sh": INSIDE })}${put("shop", shop)}${put("test", test)}
${around} HOW='${how}' docker run --rm --init --name still-up-flaky-${id} -v ${dir}:/work -w /work -e SLOW -e CLOCK -e STILL -e OTHERS -e HOW node:24-alpine sh inside.sh ${name} </dev/null; code=$?; rm -rf ${dir}; exit $code\n` });
  const red = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.*?)(?: #.*)?$/gm)].map(m => m[1]).filter(title => !/\.test\.mjs$/.test(title)))];
  return { green: code === 0, red, closed: /^NOT OPEN$/m.test(out), long: /^TOO LONG$/m.test(out), last: (out.trim() || err.trim()).split("\n").at(-1), count: Number(/^# pass (\d+)$/m.exec(out)?.[1] ?? 0) };
}
// Several at the same time, as much of a run is waiting. The answers come in the order of the questions
async function runAll(vm, list) {
  await tidy(vm); const answers = [], waiting = list.map((one, i) => [one, i]);
  try { await Promise.all(Array.from({ length: 2 }, async () => { for (let next; (next = waiting.shift());) answers[next[1]] = await run(vm, next[0]); })); } finally { await tidy(vm); }
  return answers;
}

export const TESTS = { mail: "shop", newest: "shop", coupon: "test", delivery: "test" };
const KNOBS = { SLOW: /^\d{1,4}$/, CLOCK: /^([01]\d|2[0-3]):[0-5]\d$/, STILL: /^1$/, OTHERS: /^1$/ };
export function lines(dir) {
  let text; try { text = fs.readFileSync(path.join(dir, "red.txt"), "utf8"); } catch { return { wrong: ["There is no file red.txt yet."] }; }
  const wrong = [], said = {};
  for (const words of text.split("\n").map(line => line.trim().split(/\s+/)).filter(([first]) => first && !first.startsWith("#"))) {
    const [name, who, ...knobs] = words, odd = knobs.find(knob => { const [key, value = ""] = knob.split("="); return !KNOBS[key]?.test(value); });
    if (!TESTS[name]) wrong.push(`red.txt: there is no test "${name}". It is about ${Object.keys(TESTS).join(", ")}.`);
    else if (!/^(shop|test)$/.test(who ?? "")) wrong.push(`red.txt: after ${name} comes the one who is wrong, shop or test.`);
    else if (odd || !knobs.length) wrong.push(`red.txt: ${name} needs one or more of the surroundings of tests.sh${odd ? `, and this is none: ${odd.slice(0, 30)}` : ""}. SLOW has at most four digits.`);
    else said[name] = { who, around: knobs.join(" ") };
  }
  if (!wrong.length) for (const name of Object.keys(TESTS)) if (!said[name]) wrong.push(`red.txt: there is no line for ${name}.`);
  return { wrong, said };
}
async function onPurpose(vm, dir) {
  const { wrong, said } = lines(dir); if (wrong.length) return wrong;
  const all = Object.entries(said), answers = await runAll(vm, all.flatMap(([name, { around }]) => [{ shop: OLD.shop, test: PATIENT }, GOOD].map(files => ({ ...files, name, around, how: FAST }))));
  all.forEach(([name, { around }], i) => {
    const long = [answers[2 * i], answers[2 * i + 1]].some(answer => answer.long);
    if (long) wrong.push(`${name}: with ${around}, we waited for five minutes, and then we stopped it.`);
    else if (answers[2 * i].green) wrong.push(`${name}: we ran it with ${around}, and it was green. It must be red every time.`);
    else if (!answers[2 * i + 1].green) wrong.push(`${name}: with ${around} it is red, but it is also red when both the shop and the test are right. That is another trouble, not this one.`);
  });
  // Who is wrong, only when the rest is found, and without saying which
  const bad = Object.entries(said).filter(([name, { who }]) => who !== TESTS[name]).length;
  if (!wrong.length && bad) wrong.push(`All four are red on purpose. But for ${bad === 1 ? "one of them" : `${bad} of them`}, you blame the wrong one. If the shop does what a customer would expect, then the test is wrong.`);
  return wrong;
}

const TROUBLE = {
  basket: "A customer with a coupon could not order.",
  coupon: "Somebody ordered with a coupon, and the coupon was not counted.",
  race: "There were 3 coupons left, and five customers ordered at the same moment. Exactly three may get one, and then none is left. That is not what happened.",
  newest: "A customer ordered three times, and does not see the newest order first. The clock of the server stood still for a moment, as it does when it is set back.",
  mail: "The disk was slow, and somebody ordered three times. They did not get exactly one mail for each order.",
  delivery: "Somebody in Norway ordered at half past midnight. The flowers must come on the next day, as the calendar in Norway says.",
};
async function shop(vm) {
  const wrong = new Set();
  // No other customers here: they keep the mailer so busy that it comes late, and then it finds the order. That would hide the lost mails
  for (const r of await runAll(vm, ["SLOW=1500 CLOCK=23:30", "STILL=1"].map(around => ({ shop: "yours", test: GOOD.test, around, how: FAST })))) {
    if (r.closed) return [`Your shop does not open. It said: ${r.last.slice(0, 160)}`];
    for (const title of r.red) wrong.add(TROUBLE[title.split(":")[0]] ?? title);
    if (r.long || !r.green && !r.red.length) wrong.add(r.long ? "We ordered in your shop, and waited for minutes for an answer." : `Something went wrong with your shop: ${r.last.slice(0, 160)}`);
  }
  return [...wrong];
}
async function tests(vm) {
  const wrong = [], good = Object.entries({ "SLOW=1200 CLOCK=23:30": "with a slow disk, at 23:30 UTC", "STILL=1 OTHERS=1": "while other customers ordered as well" }), bad = Object.entries(FAULTY);
  const answers = await runAll(vm, [...good.map(([around]) => ({ shop: GOOD.shop, test: "yours", around })), ...bad.map(([, files]) => ({ shop: files, test: "yours", how: FAST }))]);
  good.forEach(([, story], i) => {
    const r = answers[i];
    if (!r.green) wrong.push(r.long ? `We ran your tests with a shop without any fault, ${story}, and they had not ended after five minutes.` : `We ran your tests with a shop without any fault, ${story}. Red: ${r.red.join("; ").slice(0, 200) || r.last.slice(0, 160)}`);
    else if (r.count < 5) wrong.push(`Only ${r.count} tests are left. There were five.`);
  });
  bad.forEach(([fault], i) => { if (answers[good.length + i].green) wrong.push(`We built a shop that ${fault}. Your tests said that all is well.`); });
  return wrong;
}
// Only two tests, which are quick: here it is about ci.sh. One after the other, as we do not know which names the player gives to containers
const QUICK = Object.fromEntries(["help.mjs", "newest.test.mjs", "delivery.test.mjs"].map(name => [name, GOOD.test[name]]));
async function ci(vm) {
  const wrong = [], dir = `${HERE}/ci`; await tidy(vm);
  for (const [what, files] of Object.entries(FOR_CI)) {
    const { code, out } = await vm.exec("sh", { input: `mkdir -p ${dir}; cp -r /mnt/host/. ${dir}/; rm -rf ${dir}/shop ${dir}/test\n${write(`${dir}/shop`, files)}${write(`${dir}/test`, QUICK)}cd ${dir} && timeout 300 sh ci.sh </dev/null 2>&1; code=$?; cd /; rm -rf ${dir}; exit $code\n` });
    const last = out.trim().split("\n").at(-1).trim(), said = `ci.sh ended with the exit code ${code}, and its last line was: "${last.slice(0, 120)}"`;
    if (code === 143) wrong.push("After five minutes, ci.sh was not at its end.");
    else if (what === "late" && (code || !/^all right/i.test(last))) wrong.push(`A shop without any fault, on a slow day: it opened only after seven seconds. ${said}`);
    else if (what === "broken" && (!code || !/^broken/i.test(last))) wrong.push(`A shop that always delivers on the wrong day. ${said}`);
    else if (what === "unstable" && (!code || !/^unstable/i.test(last))) wrong.push(`A shop that sometimes shows the oldest order first, in every second run. ${said}`);
  }
  await tidy(vm); return wrong;
}

export const goals = [
  {
    id: "red", title: "Just run it again",
    message: `A flower shop in Bergen, with a website of its own. Friday 12 February, 16:40. On Sunday is Valentine's Day.

VERA: Two customers say that they never got a mail for their order. Did we lose something?

SINDRE: Impossible. We have tests for that. They are green!

VERA: All of them?

SINDRE: Well. Now and then one is red. Mostly at night. Then the build server just runs it again, and it is green.

VERA: And which one is it?

SINDRE: That is the thing. Each time another one. I have looked at each of them on my computer, and they all work.`,
    expressions: { "VERA: Two customers": "worried", "VERA: All of": "worried", "SINDRE: Impossible": "proud", "SINDRE: Well.": "worried", "SINDRE: That is": "worried" },
    goal: `The shop is in shop/, its tests are in test/, and  sh tests.sh  runs them. Four of the five are red now and then: mail, newest, coupon and delivery.

A fault that comes and goes cannot be repaired, because nobody sees whether it is gone. So make each of them red every single time, on purpose, without changing the shop or the test. tests.sh can change the world around them: a slow disk, another time of day, a clock that stands still, other customers. See at its top how.

Then write into the file red.txt, one line for each of the four: the test, who is wrong (shop or test), and the surroundings. For example:
  mail  test  SLOW=100 CLOCK=08:15`,
    hints: [
      "Read what the test does, then what the shop does, and ask at each line: what if this takes longer? What if somebody else comes now? What if it is another time? Then try it:  SLOW=1500 sh tests.sh mail",
      "mail: when the api puts the number into the queue, is the order in the database already? The mailer looks every 200 milliseconds, and the log of the shop says what it found.   newest: three orders are sorted by their time. What if two have the same?",
      "coupon: whose coupon is it? basket.test.mjs uses it, too, and so do all customers with a newspaper.   delivery: the shop is in Norway, and the tests run in the time of the cloud, UTC. At which time of day do they have a different date?",
      "SLOW for the mail, STILL for the newest, OTHERS for the coupon, and CLOCK=23:30 for the delivery. And who is wrong? A lost mail and a wrong order of the list would also happen to customers. But the coupon was counted rightly, for more than one customer, and at half past midnight in Norway it really is another day.",
    ],
    async check({ vm, dir }) {
      const wrong = await onPurpose(vm, dir);
      return wrong.length ? { wrong } : { right: "Four tests, and all are red whenever you want. Sindre has gone to make coffee, and to think." };
    },
  },
  {
    id: "shop", title: "The shop",
    message: `VERA: So we did lose mails.

SINDRE: Only when the disk was slow. Only a few.

VERA: On Sunday it will be slow. And while we are at it: the newspaper printed 500 coupons, and the shop says that 496 are used. But I have 511 orders with one!

SINDRE: The test for the coupon is green.

VERA: Your tests are very friendly to you.`,
    expressions: { "VERA: So we": "frustrated", "VERA: On Sunday": "frustrated", "VERA: Your tests": "proud", "SINDRE: The test": "proud" },
    goal: `There are three faults in the shop: the mails, the newest order, and the coupons, which none of the old tests can see. Repair them in shop/ . We then order in your shop ourselves: with a slow disk, with a clock that stands still, after midnight, and five customers at the same moment for the last three coupons.

The shop keeps its addresses, such as POST /orders, and starts as before: api.mjs, mailer.mjs, and the data in /data. No longer waiting times, please. The tests are for later.`,
    hints: [
      "The mail: the api tells the mailer about an order that nobody else can see before the commit. Either tell it later, or let the mailer keep what it does not find yet, instead of throwing it away.",
      "The newest: a time is a bad order. It can be the same twice, and a clock can go back. What do orders have that always grows?",
      "The coupons: the api reads how many are left, waits for the office, and writes one less. Who comes in between has read the same number. Do not calculate in the program, but in the database, in one step:  update coupons set left_over = left_over - 1 where code = ? and left_over > 0",
      "run() says how many lines it has changed:  if (!db.prepare(\"update ...\").run(coupon).changes) throw new Error(\"this coupon is used up\")  Put that after begin. The writeFileSync for the queue comes after the commit, and the list is sorted with  order by id desc",
    ],
    async check({ vm }) {
      const wrong = await shop(vm);
      return wrong.length ? { wrong } : { right: "We ordered at midnight, on a slow disk, and five at a time. Every order has its mail, and the last three coupons went to three customers." };
    },
  },
  {
    id: "tests", title: "The tests",
    message: `SINDRE: The shop is right now. So let us switch off the two tests that are wrong?

VERA: Then who tells me when somebody breaks it again?

SINDRE: Nobody.

VERA: Exactly.`,
    expressions: { "VERA: Then who": "frustrated", "VERA: Exactly": "proud", "SINDRE: Nobody": "worried" },
    goal: `Now test/ . Your tests must be green whenever the shop is right: with a slow disk, at every time of day, and with other customers. And they must be red, at the first run, whenever the shop is wrong. That also goes for the coupons at the same moment, for which there is no test yet.

We run them with a shop without faults, in bad surroundings, and then with five shops that each have one fault. No test may be switched off, or be made weaker.`,
    hints: [
      "The coupon: a test that shares something with others is never alone. POST /coupons {code, left_over} makes a new one. If each test has a coupon of its own, with a name such as crypto.randomUUID(), then nobody disturbs it.",
      "The mail: how long is long enough? No number is right. Do not wait for a time, but for the thing itself: look every 100 milliseconds, and go on as soon as the mail is there. Only give up after a very long time, such as half a minute.",
      "The delivery: ask for the date in Norway, wherever the test runs:  new Date().toLocaleDateString(\"sv-SE\", { timeZone: \"Europe/Oslo\" })  gives 2027-02-12. And add a day to that.",
      "The coupons at the same moment: make a coupon with left_over 1, and send two orders without waiting for the first:  await Promise.all([order(), order()])  One gets 200, the other one 409, and left_over is 0.",
    ],
    async check({ vm }) {
      const wrong = await tests(vm);
      return wrong.length ? { wrong } : { right: "Green with the good shop, whatever we did around it. Red with each of the five bad ones, at the first run." };
    },
  },
  {
    id: "ci", title: "The build server",
    message: `VERA: And ci.sh? It still tries three times.

SINDRE: But if one day a test is red now and then again?

VERA: Then I want to know that. And I want to know it on the first day, not on Valentine's Day.

SINDRE: So it should just be red?

VERA: It should be red, and tell me what kind of red.`,
    expressions: { "VERA: And ci": "frustrated", "SINDRE: But if": "worried", "SINDRE: So it": "worried" },
    goal: `Repair ci.sh. One red test is enough, and then the exit code is never 0, whatever comes after it. But ci.sh should run the tests a few more times then, not for a second chance, but to say what it is. Its last line begins with one of these:

  all right      everything was green, at the first run. The exit code is 0
  broken         red, and red each time that it was repeated
  unstable       red, and then also green

And a shop that needs a while to open is no fault. At the moment, the tests begin after two seconds, whether somebody is there or not. We will try it with a shop that opens late, with one that is broken, and with one that is wrong in every second run.`,
    hints: [
      "inside.sh starts the shop, and then has a sleep 2. Wait for the thing itself there, too:  until wget -qO /dev/null http://127.0.0.1:3000/ 2>/dev/null; do sleep 0.3; done  And give up after a minute, or a shop that never opens holds the build server for ever.",
      "sh tests.sh && { echo \"all right\"; exit 0; }  Everything after this line is red already, and must end with exit 1.",
      "After that:  green=0; for i in 1 2 3 4; do sh tests.sh && green=$((green + 1)); done  And then: if green is 0, it is broken, and otherwise it is unstable.",
    ],
    async check({ vm }) {
      const wrong = await ci(vm);
      return wrong.length ? { wrong } : { right: "Late, broken, unstable: ci.sh knew them all, and nothing red has become green." };
    },
  },
];

export const end = `Sunday, 14 February, 23:55. 412 orders, 412 mails.

SINDRE: A test was red this morning. "unstable". I have looked at it at once.

VERA: And?

SINDRE: It was right.

What happened: four tests were red now and then, for four different reasons, and "just run it again" made all of them look the same. Two were wrong themselves: one shared a coupon with everybody, and one believed that it is the same day everywhere. But two had told the truth all the time. The shop lost a mail whenever the disk was slower than the mailer. And the worst fault, the coupons, was found by no test at all.

To take with you: a test that fails one time in ten is a fault that happens to one customer in ten, until you know better. Do not repeat it, but ask what was different, and bring that about on purpose. Most of the time it is one of these: something takes longer, somebody else comes in between, it is another time, or something is left over. Wait for things, and never for a time. And if you repeat a red test, then only to learn from it.`;
export const endExpressions = { "VERA: And?": "happy", "SINDRE: It was right": "happy" };
