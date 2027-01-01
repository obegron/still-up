// SPOILERS. Needs no VM: npm test
import { execFile, execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { catalogue, result } from "../lib/game.mjs";
import { paragraphs } from "../lib/markup.mjs";
import { answer } from "../lib/watch.mjs";
import { view } from "../lib/web.mjs";
import { restore } from "../lib/files.mjs";
import * as breakin from "../levels/breakin/spoilers/goals.mjs";
import * as stars from "../levels/stars/spoilers/goals.mjs";
import * as faster from "../levels/faster/spoilers/goals.mjs";
import * as registry from "../levels/registry/spoilers/goals.mjs";
import * as handover from "../levels/handover/spoilers/goals.mjs";
import * as handoverWorld from "../levels/handover/spoilers/world.mjs";
import * as six from "../levels/six/spoilers/goals.mjs";
import * as sixWorld from "../levels/six/spoilers/world.mjs";
import * as fifty from "../levels/fifty/spoilers/world.mjs";
import * as quiet from "../levels/quiet/spoilers/goals.mjs";
import * as quietPiers from "../levels/quiet/spoilers/piers.mjs";
import * as quietWorld from "../levels/quiet/spoilers/world.mjs";
import { dice } from "../lib/dice.mjs";
import * as swarm from "../levels/swarm/spoilers/goals.mjs";
import * as jit from "../levels/jit/spoilers/goals.mjs";
import * as museum from "../levels/museum/spoilers/goals.mjs";
import * as cdn from "../levels/cdn/spoilers/goals.mjs";
import { BAD, GOOD, visits } from "../levels/cdn/spoilers/world.mjs";
import * as checkout from "../levels/checkout/spoilers/goals.mjs";
import * as flaky from "../levels/flaky/spoilers/goals.mjs";
import * as firewall from "../levels/firewall/spoilers/goals.mjs";
import * as invoices from "../levels/invoices/spoilers/goals.mjs";
import * as knock from "../levels/knock/spoilers/goals.mjs";
import * as leak from "../levels/leak/spoilers/goals.mjs";
import { goals, judge, make, parse } from "../levels/pki/spoilers/goals.mjs";

const temp = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-test-")); t.after(() => fs.rmSync(dir, { recursive: true })); return dir; };

test("restore gives the original back, and keeps what the player made", t => {
  const dir = temp(t), a = path.join(dir, "a"), b = path.join(dir, "b"), keep = path.join(dir, "keep");
  fs.mkdirSync(path.join(a, "sub"), { recursive: true }); fs.writeFileSync(path.join(a, "sub/x"), "1"); fs.writeFileSync(path.join(a, "y"), "2");
  assert.equal(restore(a, b, keep), 0);
  fs.utimesSync(path.join(a, "y"), 1000, 1000);
  const inode = fs.statSync(path.join(b, "sub/x")).ino;
  fs.writeFileSync(path.join(b, "sub/x"), "changed"); fs.writeFileSync(path.join(b, "mine"), "3"); fs.mkdirSync(path.join(b, "new/deep"), { recursive: true }); fs.writeFileSync(path.join(b, "new/deep/z"), "4"); fs.rmSync(path.join(b, "y"));
  assert.equal(restore(a, b, keep), 3);
  assert.ok(!fs.existsSync(path.join(b, "new"))); assert.equal(fs.readFileSync(path.join(keep, "new/deep/z"), "utf8"), "4");
  assert.equal(fs.readFileSync(path.join(b, "sub/x"), "utf8"), "1"); assert.equal(fs.readFileSync(path.join(b, "y"), "utf8"), "2");
  assert.equal(fs.statSync(path.join(b, "sub/x")).ino, inode);   // containers have it mounted
  assert.ok(!fs.existsSync(path.join(b, "mine"))); assert.equal(fs.statSync(path.join(b, "y")).mtimeMs, 1000e3);
  assert.equal(fs.readFileSync(path.join(keep, "sub/x"), "utf8"), "changed"); assert.equal(fs.readFileSync(path.join(keep, "mine"), "utf8"), "3");
});

test("the letters: only the exact list is right", async t => {
  const dir = temp(t), taken = make(path.join(dir, "w")), check = goals.find(g => g.id === "letters").check, file = path.join(dir, "taken.txt");
  const answer = async lines => { fs.writeFileSync(file, lines.join("\n")); return check({ dir }); };
  assert.equal(taken.length, 1261);
  assert.match((await check({ dir })).wrong[0], /no taken.txt/);
  assert.ok((await answer(taken)).right); assert.ok((await answer([...taken].reverse().concat("", ""))).right);
  assert.match((await answer(taken.slice(1))).wrong.join(), /^1 customers whose data is gone/);
  assert.match((await answer([...taken, "1007"])).wrong.join(), /^1 customers would get a letter for nothing/);
  assert.match((await answer([...taken, "1"])).wrong.join(), /^1 of your ids are no customers/);
  assert.match((await answer(["1001 Geir"])).wrong[0], /no id: 1001 Geir/);
});

test("judge: leaks, a partner without service, and a partner that sees too much", () => {
  const P = ["acme-logistics", "fjord-freight", "lumen-support"];
  const customers = P.map((p, i) => ({ id: i, phone: `+${i}`, postcode: "0150", partners: [p] }));
  const show = list => JSON.stringify(list.map(({ partners, ...c }) => c));
  const good = [{ group: "www", code: "200", name: "/", body: "Nordlys Parcels" }, { group: "leak", code: "404", name: "x", body: "not found" },
    ...P.map((p, i) => ({ group: `works:${p}`, code: "200", name: p, body: show([customers[i]]) }))];
  const with_ = change => judge([...good, change], customers, "0150");
  assert.deepEqual(judge(good, customers, "0150"), { broken: [], leaks: [], tried: 1, odd: [] });
  assert.equal(with_({ group: "leak", code: "200", name: "x", body: show(customers) }).leaks.length, 1);
  assert.match(with_({ group: "works:fjord-freight", code: "404", name: "fjord-freight, old name", body: "" }).broken[0], /cannot work when it uses the name b2b/);
  assert.match(with_({ group: "works:acme-logistics", code: "200", name: "x", body: show(customers) }).broken[0], /other customers than its own/);
  assert.match(with_({ group: "www", code: "000", name: "/", body: "" }).broken[0], /website/);
});

test("parse reads the answers of a probe", () => {
  assert.deepEqual(parse('{"a":1}\n\n#### leak 200 name b2b\n\n#### www 000 website /\n').map(a => [a.group, a.code, a.name, a.body.trim()]),
    [["leak", "200", "name b2b", '{"a":1}'], ["www", "000", "website /", ""]]);
});

test("the flower shop: both lists of numbers, and the evidence", async t => {
  const dir = temp(t), who = breakin.goals.find(g => g.id === "who"), say = lines => { fs.writeFileSync(path.join(dir, "intruder.txt"), lines.join("\n")); return who.check({ dir }); };
  assert.equal(breakin.data().orders, 4200); assert.equal(breakin.data().taken.size, 657); assert.equal(breakin.data().log.length, 6805);
  const theirs = breakin.data().log.filter(line => / 192\.0\.2\./.test(line)).map(line => line.split(" ")[0]);
  assert.match(who.check({ dir }).wrong[0], /no file intruder.txt/);
  assert.ok(say(theirs).right); assert.match(say(theirs.slice(1)).wrong.join(), /^1 requests/); assert.match(say([...theirs, "40211"]).wrong.join(), /^1 of your numbers/);
  assert.match(breakin.evidence(dir)[0], /no folder/);
  fs.mkdirSync(path.join(dir, "evidence"));
  assert.equal(breakin.evidence(dir).length, 2);
  for (const name of ["metrics", "winter"]) fs.copyFileSync(new URL(`../levels/breakin/spoilers/${name}.py.txt`, import.meta.url), path.join(dir, "evidence", name));
  assert.match(breakin.evidence(dir).join(), /^In evidence\/, the data/);
  fs.writeFileSync(path.join(dir, "evidence/data.gz"), gzipSync([...breakin.data().taken].map(id => `1|A B;c${id}@mail.example;1234`).join("\n")));
  assert.deepEqual(breakin.evidence(dir), []);
});

test("the lamp shop: what each kind of request uses up", () => {
  const all = { connections: ["/article/lamp-{n}", "/article/lamp-7", "/article/99999999999", "/search?q=lamp&max=cheap"], memory: ["/search?q=lamp&newsletter={n}", "/search?q=lamp+3&max=20&newsletter={n}", "/search?q=lamp+{n}"],
    log: ["/search?q=lamp", "/search?q=lamp+1&max=50", "/basket?user=u1&add={n}"], undefined: ["/article/7", "/article/{n}", "/health", "/search", "/basket?user=u{n}", "/basket?user=u1&add=lamp", "/nothing/{n}"] };
  for (const [what, requests] of Object.entries(all)) for (const request of requests) assert.equal(String(leak.usesUp(request)), what, request);
  assert.deepEqual(leak.found("lamp 12", 20).map(row => row[0]), Array.from({ length: 11 }, (_, i) => 1260 + i));
  assert.equal(leak.found("lamp 1", 90).length, 200);   // never more
  assert.equal(leak.found("lamp 7", 17)[0][2], 17);
});

test("the invoices: missing, wrong and right ones", t => {
  const dir = temp(t); invoices.make(dir);
  assert.match(invoices.missing(dir).join(), /^There are no invoices for 8 days, the first is 2026-06-01\.$/);
  const write = (day, lines) => fs.writeFileSync(path.join(dir, `jobs/invoices/${day}.csv`), `${lines.join("\n")}\n`);
  for (let d = 1; d <= 8; d++) write(`2026-06-0${d}`, invoices.invoices(`2026-06-0${d}`).reverse());
  assert.deepEqual(invoices.missing(dir), []);
  write("2026-06-03", invoices.invoices("2026-06-04")); assert.match(invoices.missing(dir).join(), /^The invoices of 2026-06-03 do not fit/);
  fs.rmSync(path.join(dir, "jobs/invoices/2026-05-31.csv")); assert.match(invoices.missing(dir).join(), /old invoices of 2026-05-31 are gone/);
});

test("counting stars: awk counts what the check expects, and ps is read rightly", t => {
  const dir = temp(t); stars.make(dir); const awk = night => execFileSync("awk", ["-f", "count.awk", `nights/${night}/001.pic`], { cwd: dir, encoding: "utf8" }).trim();
  for (const night of ["clear", "meteors"]) assert.equal(Number(awk(night)), stars.stars(stars.NIGHTS[night]["001.pic"]));
  const list = stars.read("PID RSS COMMAND\n 12 1m sh limits.sh nights/clear\n 13 800 sh night.sh nights/clear\n 14 12m awk -f count.awk nights/clear/001.pic\n 15 30m docker run --name night x sh /night/night.sh\n 16 700 sh -c while sleep 3 night.sh-progress\n 17 900 ps -o pid,rss,args");
  assert.deepEqual(list.map(p => p.pid), ["13", "14", "16"]); assert.equal(Math.round(list[1].mb), 12);
});

test("twice as fast: which line is at fault", t => {
  const dir = temp(t), say = text => { fs.writeFileSync(path.join(dir, "lines.txt"), text); return faster.lines(dir).join(); }, all = Object.entries(faster.FAULTS);
  assert.equal(say(all.map(([who, key]) => `${who}: ${key} = 1`).join("\n")), ""); assert.match(say("door net/ipv4/ip_forward\nmoves vm.swappiness"), /^moves: vm\.swappiness is not the one.*begins with boards.*begins with spectators\.$/);
  const conf = fs.readFileSync(new URL("../levels/faster/files/99-fast.conf", import.meta.url), "utf8"); for (const [, key] of all) assert.match(conf, new RegExp(`^${key} = `, "m"));
});

test("release day: what machines.txt may say", () => {
  const right = "Machine 1: version 2\nmachine 2: 1\nmachine 3: nothing\nturned away by the line\n";
  assert.deepEqual(registry.seen(right), []); assert.match(registry.seen().join(), /no file/); assert.match(registry.seen("machine 9: x").join(), /do not understand/);
  assert.match(registry.seen(right.replace("nothing", "2").replace("2: 1", "2: 2")).join(), /machines 2 and 3 do not/); assert.match(registry.seen(right.replace("line", "docker")).join(), /not docker/);
});

test("it depends on the shore: what found.txt may say", () => {
  assert.deepEqual(swarm.found("Bookings asks seats at an address of the network ingress\n"), []); assert.deepEqual(swarm.found("# yes\nbookings asks seats at an address of ingress."), []);
  assert.match(swarm.found().join(), /no file/); assert.match(swarm.found("a\nb").join(), /one line/); assert.match(swarm.found("the seats are wrong").join(), /do not understand/);
  assert.match(swarm.found("bookings asks boats at an address of the network ingress").join(), /no service boats/); assert.match(swarm.found("page asks bookings at an address of the network ingress").join(), /another reason/);
  assert.match(swarm.found("bookings asks seats at an address of the network docker_gwbridge").join(), /not one of the network docker_gwbridge/);
});

test("just in time: the texts of the bureau", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-test-")); jit.make(dir);
  const texts = JSON.parse(fs.readFileSync(path.join(dir, "texts.json"), "utf8")); fs.rmSync(dir, { recursive: true });
  assert.equal(Object.keys(texts).length, 4000); assert.equal(new Set(Object.values(texts)).size, 4000);   // no two are the same, or a hash would mix them up
  assert.match(texts[17], /Number 17: 149 kroner\.$/);
});

test("perfectly good computers: what when.txt may say", () => {
  assert.deepEqual(museum.found("2038-01-19 03:14:07\n1901-12-13T20:45:52\n"), []); assert.match(museum.found().join(), /no file/); assert.match(museum.found("2038-01-19 03:14:07").join(), /We found 1/);
  assert.match(museum.found("2038-01-19 03:14:07\n2038-01-19 03:14:08").join(), /did not believe that it is 2038/); assert.match(museum.found("2038-01-19 03:14:08\n1901-12-13 20:45:52").join(), /not the last second/);
});

test("my sister sees something else: pages, rules and letters", () => {
  const page = (parts, extra = "") => ({ status: 200, headers: {}, body: `${parts["header.html"]}<form action="/order"></form><script>${parts["order.js"]}</script>${extra}${parts["footer.html"]}` });
  assert.deepEqual(cdn.judge(page(GOOD)), []); assert.equal(cdn.judge(page(BAD)).length, 5); assert.match(cdn.judge(page(GOOD, "<script src=//x.test/a.js></script>")).join(), /not the bakery's/); assert.match(cdn.judge({ status: 0 }).join(), /does not answer/);
  const rules = (text, body = '<script src="/order.js"></script>') => cdn.policy({ headers: text ? { "content-security-policy": text } : {}, body });
  assert.deepEqual(rules("default-src 'none'; script-src 'self'; form-action 'self'"), []); assert.match(rules("").join(), /not told/); assert.match(rules("default-src 'self' https:; form-action 'self'").join(), /also run/);
  assert.match(rules("default-src 'self'; form-action 'self'", "<script>1</script>").join(), /not even run/); assert.match(rules("script-src 'self'; form-action 'self'").join(), /still send/); assert.match(rules("default-src 'self'").join(), /form could/);
  const { robbed } = visits(); assert.deepEqual(cdn.letter(robbed.join("\n")), []); assert.equal(robbed.length, 98); assert.match(cdn.letter("c1").join(), /no customer/);
});

test("a blog wrote about us: the circle and the books", () => {
  const right = "orders waits for payments\npayments waits for orders\norders waits for a connection\ncustomers 4\n";
  assert.deepEqual(checkout.circle(right), []); assert.match(checkout.circle().join(), /no file/); assert.match(checkout.circle(right + "db waits for me").join(), /do not understand/);
  assert.match(checkout.circle(right.replace("4", "3")).join(), /with so few/); assert.match(checkout.circle(right + "gateway waits for orders").join(), /One line does not/);
  const books = { missing: { chair: 0 }, paid: [[701, "a", 1], [702, "b", 2]], charges: [[701, 1], [702, 2]] };
  assert.deepEqual(checkout.trouble(books), []); assert.deepEqual(checkout.trouble({ ...books, missing: { chair: 3 } }, 700, { chair: 3 }), []);
  assert.match(checkout.trouble({ ...books, missing: { chair: 3 } }).join(), /gone.*chair 3/); assert.match(checkout.trouble({ ...books, charges: [[701, 1], [702, 2], [703, 1]] }).join(), /number 703/);
  assert.match(checkout.trouble({ ...books, charges: [[701, 1], [701, 1], [702, 2]] }).join(), /twice/); assert.match(checkout.trouble({ ...books, charges: [[701, 1]] }).join(), /never charged them: 1/);
});

test("just run it again: what red.txt may say", t => {
  const dir = temp(t), say = text => { fs.writeFileSync(path.join(dir, "red.txt"), text); return flaky.lines(dir); };
  assert.deepEqual(say("mail shop SLOW=1500\nnewest shop STILL=1\n# later\ncoupon test OTHERS=1 SLOW=10\ndelivery test CLOCK=23:30\n").wrong, []);
  assert.match(say("mail shop SLOW=1;reboot").wrong.join(), /this is none/); assert.match(say("mail SLOW=1").wrong.join(), /shop or test/); assert.match(say("mail shop SLOW=1").wrong.join(), /no line for newest/);
  assert.equal(Object.keys(flaky.FAULTY).length, 5); assert.equal(new Set([flaky.GOOD, ...Object.values(flaky.FAULTY), ...Object.values(flaky.FOR_CI)].map(files => JSON.stringify(files))).size, 8);
});

test("the firewall: what is open and should not be, and the other way round", t => {
  const dir = temp(t), audit = lines => { fs.writeFileSync(path.join(dir, "open.txt"), lines.join("\n")); return firewall.goals[0].check({ dir }); };
  assert.ok(audit(firewall.HOLES).right); assert.match(audit(firewall.HOLES.slice(1)).wrong.join(), /^1 connections/); assert.match(audit([...firewall.HOLES, "10.50.0.5 9100"]).wrong.join(), /^This one is allowed/);
  for (const hole of firewall.HOLES) { const [from, port] = hole.split(" "); assert.ok(!firewall.allowed(from, Number(port)), hole); }
  const all = Object.keys(firewall.WHO).flatMap(from => [80, 22, 9100, 6379, 3000].map(port => [from, port])), good = all.map(q => firewall.allowed(...q));
  assert.equal(good.filter(Boolean).length, 14); assert.deepEqual(firewall.judge(all, good), []);
  assert.match(firewall.judge([["10.60.0.5", 6379]], [false]).join(), /The studio \(10\.60\.0\.5\) does not reach the playlist/);
  assert.match(firewall.judge([["10.60.0.5", 6379, "172.17.0.2"]], [true]).join(), /own address/);
});

test("somebody is knocking: what the two logs tell", t => {
  const dir = temp(t); knock.make(dir); const edge = fs.readFileSync(path.join(dir, "log/edge.log"), "utf8").trim().split("\n").map(line => line.split(" "));
  const inside = new Set(edge.filter(l => l[3].startsWith("/office") && l[4] === "200").map(l => l[1])), logged = new Set(edge.filter(l => l[3] === "/login" && l[4] === "303").map(l => l[1]));
  assert.deepEqual([...inside].filter(a => !logged.has(a)), ["203.0.113.140"]);   // the only one inside without a login
  assert.deepEqual(edge.map(l => l[0]), edge.map(l => l[0]).sort()); assert.ok(edge.at(-1)[0] < "2026-10-21T08:15");
  const guessed = edge.findLast(l => l[1] === "203.0.113.66" && l[4] === "303")[0], office = fs.readFileSync(path.join(dir, "log/office.log"), "utf8");
  assert.ok(office.includes(`${guessed.slice(0, 19).replace("T", " ")} login jonas ok`)); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "office/sessions.json")))[knock.STOLEN].since, guessed.slice(0, 19).replace("T", " "));
  const say = text => { fs.writeFileSync(path.join(dir, "intruder.txt"), text); return knock.intruder(dir).join(); };
  assert.equal(say("Jonas:\n203.0.113.66, 203.0.113.140"), ""); assert.match(say("jonas 203.0.113.66"), /again later/); assert.match(say("maja jonas 203.0.113.66 203.0.113.140"), /not the only one/);
});

test("texts for the page: names and commands", () => {
  const flat = text => paragraphs(text).map(({ block, parts }) => block ? `[${parts[0].code}]` : parts.map(p => p.who ? `<${p.who}>` : p.code ? `[${p.code}]` : p.text).join("")).join("|");
  assert.equal(flat("MR. JIT: Not now!\n\nJONAS, who built it: It runs."), "<MR. JIT>Not now!|<JONAS>, who built it: It runs.");
  assert.equal(flat("Open it with  npx still-up shell.  The museum is at  curl http://x , the gate at  /gate , and so on."), "Open it with [npx still-up shell]. The museum is at [curl http://x], the gate at [/gate], and so on.");
  assert.equal(flat("docker ps -a  also shows those that have stopped. docker logs www  shows the last words."), "[docker ps -a] also shows those that have stopped. [docker logs www] shows the last words.");
  assert.equal(flat("Write two lines:\n  1994-06-01 10:00:00\nThen look with  ls -a ."), "Write two lines:|[1994-06-01 10:00:00]|Then look with [ls -a].");
  assert.equal(flat("Give up?"), "Give up?");
});

test("portraits follow the current dialogue and default to neutral", async () => {
  const every = await catalogue(), mine = { dir: "/x", done: [], hints: {} };
  const page = () => view(every, { playing: "museum", levels: { museum: mine } }, true).now;
  const terry = task => task.message.map(line => line.parts[0]).filter(part => part.who === "TERRY").map(part => part.portrait);
  assert.deepEqual(terry(page().tasks[0]), ["/portraits/terry/proud.webp", "/portraits/terry/worried.webp"]);
  assert.ok(!JSON.stringify(page()).includes("terry/shocked.webp"));
  mine.done.push(museum.goals[0].id);
  assert.deepEqual(terry(page().tasks[1]), ["/portraits/terry/frustrated.webp", "/portraits/terry/shocked.webp"]);
  const level = every.find(l => l.id === "museum");
  level.goals = [{ ...level.goals[0], message: "TERRY: Four bytes.", expressions: undefined }];
  mine.done = [];
  assert.deepEqual(terry(page().tasks[0]), ["/portraits/terry/neutral.webp"]);
});

test("each expression belongs to somebody who speaks, and has a picture", async () => {
  const faces = fileURLToPath(new URL("../lib/page/portraits", import.meta.url)), bad = [];
  for (const l of await catalogue()) for (const [text, all = {}] of [...l.goals.map(g => [g.message, g.expressions]), [l.end, l.endExpressions]]) for (const [line, face] of Object.entries(all)) {
    const who = /^(\p{Lu}[\p{Lu}. ]+)(?=[,:])/u.exec(line)?.[1].toLowerCase().normalize("NFD").replace(/\p{M}|\./gu, "").replaceAll(" ", "-");
    if (!text.split("\n").some(it => it.startsWith(line)) || !fs.existsSync(path.join(faces, who ?? "", `${face}.webp`))) bad.push(`${l.id}: ${line}: ${face}`);
  }
  assert.deepEqual(bad, []);
});

test("the visitor of the dashboard", async () => {
  assert.deepEqual(answer("0 0 200 0.0123"), { which: 0, ok: true, ms: 12, what: "200" }); assert.deepEqual(answer("3 0 502 1.5"), { which: 3, ok: false, ms: 1500, what: "error 502" });
  assert.equal(answer("1 7 000 0.001").what, "no connection"); assert.equal(answer("1 28 000 10.0").what, "no answer in 10 seconds"); assert.equal(answer("1 1 ").what, "no answer"); assert.equal(answer(""), undefined); assert.equal(answer("sh: x"), undefined);
  for (const l of await catalogue()) for (const { name, ask, on } of l.watch ?? []) { assert.ok(name && /https?:\/\//.test(ask), l.id); assert.ok(l.machines > 1 ? on >= 1 && on <= l.machines : on === undefined, l.id); }
});

test("the page is not told what only the spoilers know", async () => {
  const every = await catalogue();
  for (const l of every) {
    const text = JSON.stringify(view(every, { playing: l.id, levels: { [l.id]: { dir: "/x", done: [], hints: {}, started: true } } }, true));
    for (const goal of l.goals) for (const hint of goal.hints) assert.ok(!text.includes(JSON.stringify(paragraphs(hint))), l.id);
    for (const goal of l.goals.slice(1)) assert.ok(!text.includes(JSON.stringify(paragraphs(goal.goal))), l.id);
    assert.ok(!text.includes(JSON.stringify(paragraphs(l.end))), l.id);
  }
});

test("handover: each night can be found out, and the files alone tell it", () => {
  const seconds = t => { const [h, m, s] = t.split(":").map(Number); return (h + 2) % 24 * 3600 + m * 60 + s; }, seen = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const { files, says, truth } = handoverWorld.lastNight(seed), read = name => files[name].trim().split("\n").map(line => JSON.parse(line));
    const orders = read("orders.jsonl"), backup = new Set(read("backup.jsonl").map(o => o.number)), made = read("made.jsonl"), done = new Set([...made, ...read("aside.jsonl")].map(o => o.number)), paid = new Set(read("refunds.jsonl").map(r => r.number));
    const hours = Object.entries(Object.groupBy(orders, o => o.at.slice(0, 2))).sort((a, b) => b[1].length - a[1].length), at = new Map(orders.map(o => [o.number, seconds(o.at)]));
    const found = [orders.filter(o => handover.readable(o.many)).reduce((sum, o) => sum + o.many, 0) === Number(/\d+/.exec(says[0])[0]), orders.every(o => backup.has(o.number)), !orders.some(o => o.page === "/fax"), says[3].includes(`between ${hours[0][0]}`),
      made.every(m => seconds(m.at) - at.get(m.number) <= 1200), new Set(made.map(m => m.number)).size === made.length, files["complaints.txt"].trim().split("\n").every(line => paid.has(Number(/order (\d+)/.exec(line)[1]))), orders.every(o => done.has(o.number))];
    assert.deepEqual(found, truth, `night ${seed}`); assert.ok(truth.includes(true) && truth.includes(false)); seen.add(JSON.stringify(truth));
    assert.equal(read("backup.jsonl").length, orders.length); assert.deepEqual(handover.facts(truth.map((is, i) => `${i + 1} ${is}`).join("\n"), seed), []); assert.equal(handover.facts(truth.map((is, i) => `${i + 1} ${i === 3 ? !is : is}`).join("\n"), seed).length, 1);
    const { waiting, fault } = handoverWorld.tonight(seed); assert.equal(waiting.some(o => !handover.readable(o.many)), fault === "paper");
  }
  assert.ok(seen.size > 60);
});

test("handover: what became of the orders", () => {
  const o = (number, many = 2) => ({ number, many }), text = list => list.map(one => JSON.stringify(one)), judge = (orders, all) => handover.judge(orders, { made: [], aside: [], orders: [], ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, text(v)])) }).join(" ");
  assert.equal(judge([o(1), o(2, "two")], { made: [o(1)], aside: [o(2, "two")] }), ""); assert.equal(judge([o(2, "two")], { made: [o(2, 2)] }), "");
  assert.match(judge([o(1)], {}), /is gone/); assert.match(judge([o(1)], { made: [o(1), o(1)] }), /more than once/); assert.match(judge([o(1)], { orders: [o(1)] }), /still waits/);
  assert.match(judge([o(1)], { aside: [o(1)] }), /everybody can read it/); assert.match(judge([o(2, "two")], { made: [o(2, "two")] }), /how many pancakes/); assert.deepEqual(handover.judge([], undefined), ["The queue does not answer."]);
});

test("six: all spellings are the same address, and only the right doorman is right", async t => {
  const same = (a, b) => { const list = new net.BlockList(); list.addAddress(a, "ipv6"); return list.check(b, "ipv6"); }, folder = new URL("../levels/six/", import.meta.url);
  for (let seed = 1; seed <= 60; seed++) {
    const roll = dice(seed), address = sixWorld.BOOK | sixWorld.anywhere(roll, 96), [a, b] = [sixWorld.spell(address, roll), sixWorld.spell(address, roll)]; assert.ok(net.isIPv6(a) && net.isIPv6(b) && same(a, b), `${a} ${b}`);
    assert.equal(new Set(sixWorld.night(seed).map(n => n.fault)).size, 2);
    const dir = path.join(temp(t), "files"); six.make(dir, seed); const cases = six.customers(seed, dice(seed + 1000));
    const judge = async file => { const to = path.join(dir, `test-${file.split("/")[0]}.mjs`); fs.copyFileSync(new URL(file, folder), to); const { may } = await import(pathToFileURL(to).href); return cases.filter(c => c.senders.map(may).filter(Boolean).length !== c.may).length; };
    assert.equal(await judge("spoilers/good/doorman.mjs"), 0, `night ${seed}`); assert.ok(await judge("files/doorman.mjs") >= 4, `night ${seed}`);
  }
});

test("fifty: whoever follows the rules finds the lost food in every night", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { csv, lost } = fifty.lastNight(seed), rows = csv.trim().split("\n").slice(1).map(l => l.split(";")), minute = t => ((Number(t.slice(0, 2)) + 2) % 24) * 60 + Number(t.slice(3));
    const found = fifty.cabinets(seed).filter(c => {
      const mine = rows.filter(r => r[1] === c.id), [above, minutes] = c.kind === "frozen" ? [-15, 60] : [8, 120]; let still = 1, silent = false, warm = 0;
      mine.forEach(([time, , , said], i) => { const [n, unit] = said.split(" "), t = unit === "F" ? (n - 32) * 5 / 9 : Number(n); if (t > above) warm += 5; if (!i) return; still = said === mine[i - 1][3] ? still + 1 : 1; if (still > 12 || minute(time) - minute(mine[i - 1][0]) >= 60) silent = true; });
      return warm > minutes || silent;
    }).map(c => c.id);
    assert.deepEqual(found, lost, `night ${seed}`); const { ways, open, timetable } = fifty.night(seed); assert.equal(new Set(ways).size, 2); assert.ok(!open || open !== timetable);
  }
});

// Runs a change.mjs in the seven harbours of a number, and gives what is wrong in each
async function inHarbours(seed, program) {
  const at = file => fileURLToPath(new URL(`../levels/quiet/spoilers/${file}`, import.meta.url)), dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-unit-"));
  const run = (args, env = {}) => new Promise(done => execFile(process.execPath, args, { env: { ...process.env, ...env }, timeout: 20000 }, error => done(error ? error.killed ? 124 : error.code : 0)));
  try {
    fs.writeFileSync(path.join(dir, "change.mjs"), program);
    return await Promise.all(quietPiers.harbours(seed).map(async (h, i) => {
      const port = await new Promise(done => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); }), file = path.join(dir, `${i}.json`), url = `http://127.0.0.1:${port}`;
      fs.writeFileSync(file, JSON.stringify({ piers: h.piers, boats: h.boats, trouble: h.trouble })); const server = spawn(process.execPath, [at("given/piers.mjs"), file, String(port)], { stdio: "ignore" });
      try {
        for (let n = 0; n < 200; n++) { if (await fetch(url).then(() => true, () => false)) break; await new Promise(done => setTimeout(done, 25)); }
        const code = await run([path.join(dir, "change.mjs")], { HARBOUR: url }); return quietPiers.judge(h, await (await fetch(`${url}/history`)).json(), code);
      } finally { server.kill(); }
    }));
  } finally { fs.rmSync(dir, { recursive: true }); }
}
test("quiet: only a change that looks again, keeps the rules and knows when not to happen is right", async () => {
  const good = fs.readFileSync(new URL("../levels/quiet/spoilers/good/change.mjs", import.meta.url), "utf8"), cron = fs.readFileSync(new URL("../levels/quiet/spoilers/given/change.mjs", import.meta.url), "utf8");
  const other = (from, to) => { assert.ok(good.includes(from), from); return good.replace(from, to); };
  await Promise.all([1, 2, 3].map(async seed => assert.deepEqual((await inHarbours(seed, good)).flat(), [], `harbours ${seed}`)));
  const wrong = { cron, "wakes people": other("if (!boats[boat].sleeping) ", ""), "forgets the fish": other(" || boats[boat].power && !p.power", ""), "does not go back": other("[move] = there ?? back ?? []", "[move] = there ?? []"), "says nothing": other("there ? 0 : 3", "0"),
    "gives up when nobody answers": other('catch { console.log(...move, "no answer"); await sleep(200); }', "catch { process.exit(3); }"), "one version for all": other("version: now.version", "version: 1") };
  await Promise.all(Object.entries(wrong).map(async ([what, program]) => { const found = []; for (const seed of [1, 2, 3]) if (!found.length) found.push(...(await inHarbours(seed, program.replace("for (;;) {", "for (let n = 0; ; n++) { if (n > 60) process.exit(1);"))).flat()); assert.ok(found.length, what); }));
});
test("quiet: the lamps of the board, and the nights", async () => {
  const all = quiet.cases(dice(5)), usual = { fog: 5, light: 5, radio: 5, water: 360 }, bad = { fog: v => v < 200, light: v => v < 70, radio: v => v > 3, water: v => v < 1 };
  assert.deepEqual(quiet.lamps(all, all.map(({ name, last, now }) => !Number.isFinite(last.value) || now - last.at > 3 * usual[name] * 60000 || bad[name](last.value))), []);
  assert.match(quiet.lamps(all, all.map(({ name, last }) => bad[name](last.value))).join(" "), /nothing since then|not a number/);
  for (let seed = 1; seed <= 200; seed++) {
    const { real, silent, turned } = quietWorld.night(seed), text = quietWorld.notices(seed); assert.equal(new Set(real).size, 2); assert.notEqual(silent, turned.name);
    // the last word of the captain about pier 3 and this Thursday
    const open = /Thursday, 25 November, at 06:10 comes to pier 3/.test(text) && !/does not count any more/.test(text); assert.equal(open, real.includes("pier-3"), `night ${seed}`);
  }
});

test("the result tells how it went, and not who it was", () => {
  const mine = { hints: { a: 1, b: 2 }, checks: 1, began: 1, ended: 23 * 60000, seed: 7 };
  assert.equal(result({ id: "x", title: "X", night: true }, mine), 'Still Up: "X" is solved\n23 minutes, 1 check, 3 hints\nnpx still-up start x   (night 7)');
  assert.equal(result({ id: "x", title: "X", callers: "customers" }, { hints: {}, failed: 0, seed: 7 }), 'Still Up: "X" is solved\nno hints, 0 failed calls of customers\nnpx still-up start x');
});

test("every level has what the player needs", async () => {
  const every = await catalogue(), story = every.filter(l => !l.side);
  assert.deepEqual(story.map(l => l.chapter), story.map((_, i) => i + 1));
  assert.deepEqual(every.slice(0, story.length), story);
  for (const l of every) {
    assert.ok(l.title && l.when && l.learn && l.minutes && l.roles.length && l.images.length && l.servers.length && l.clock && l.end, l.id);
    assert.ok(l.difficulty >= 1 && l.difficulty <= 5);
    for (const goal of l.goals) assert.ok(goal.title && goal.message && goal.goal && goal.check && goal.hints.length >= 3, `${l.id} ${goal.id}`);
  }
});

test("nothing in the package tells about the computer that it was made on", () => {
  const root = fileURLToPath(new URL("..", import.meta.url)), found = [];
  for (const top of ["bin", "lib", "levels", "README.md", "package.json"]) {
    const files = fs.statSync(path.join(root, top)).isDirectory() ? fs.readdirSync(path.join(root, top), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name)) : [path.join(root, top)];
    for (const file of files) {
      const raw = fs.readFileSync(file), text = (file.endsWith(".gz") ? gunzipSync(raw) : raw).toString("latin1");
      const local = [os.homedir(), os.hostname().length > 5 && os.hostname()].filter(Boolean).find(word => text.includes(word)) ?? text.match(/\/home\/[a-z]\w*|\/Users\/\w+|\/run\/user\/\d+|\/tmp\/claude\S*/)?.[0];
      if (local) found.push(`${path.relative(root, file)}: ${local}`);
    }
  }
  assert.deepEqual(found, []);
});

test("k8s: whoever leaves at once loses visitors, and whoever stays for a while is not to blame for a slow network", async () => {
  const { theirs } = await import("../levels/k8s/spoilers/goals.mjs"), told = [100e3, 200e3], off = "a connection that broke off";
  const counts = (seconds, what = off) => theirs([{ what, at: seconds * 1e3 }], told).length;
  for (const at of [50, 100, 103, 201, 205]) assert.equal(counts(at), 1, `at ${at} s`);
  for (const at of [107, 118, 150, 216, 240]) assert.equal(counts(at), 0, `at ${at} s`);
  assert.equal(counts(216, "turned away"), 0); assert.equal(counts(216, "an error"), 1); assert.equal(counts(216, "no answer for 60 seconds"), 1); assert.equal(counts(400), 1);
  assert.equal(theirs([{ what: off, at: 5e3 }], []).length, 1);
});
