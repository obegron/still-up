// SPOILERS. The story, the hints and the checks of level cdn. Play it first.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BAD, fetches, GOOD, hash, NOW, sums, THIEF, visits } from "./world.mjs";

const COPIES = { web1: "172.30.0.11", web2: "172.30.0.12", web3: "172.30.0.13" };
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  fs.mkdirSync(path.join(dir, "logs")); fs.writeFileSync(path.join(dir, "logs/fetches.log"), fetches()); fs.writeFileSync(path.join(dir, "logs/visits.log"), visits().log);
}
// The internet of this morning is a container. It says what it is asked for
const INTERNET = `const files = JSON.parse(process.env.FILES); require("node:http").createServer((req, res) => { console.log("asked for", req.url); const text = files[req.url.split("/").pop()]; res.writeHead(text ? 200 : 404).end(text ?? "not here"); }).listen(80);`;
const internet = (vm, files) => vm.mustExec(`docker rm -f internet >/dev/null 2>&1; read -r FILES; export FILES; docker run -d --init --name internet --restart unless-stopped --network bakery --ip 172.30.0.200 --network-alias cdn.quicklibs.test -e FILES node:24-alpine node -e '${INTERNET}'`, { input: JSON.stringify({ ...files, SHA256SUMS: sums(files) }) + "\n" });
export async function prepare(vm) {
  await vm.mustExec("docker network inspect bakery >/dev/null 2>&1 || docker network create --subnet 172.30.0.0/24 bakery");
  await internet(vm, BAD);
}
// What each copy has fetched last, with the time of that
export async function before(vm) {
  const put = Object.values(NOW).map(({ copy, at, bad }) => Object.keys(GOOD).map((name, i) =>
    `printf %s '${Buffer.from((bad.includes(name) ? BAD : GOOD)[name]).toString("base64")}' | base64 -d > /${copy}/${name}; touch -d @${at / 1000 + i} /${copy}/${name}\n`).join("")).join("");
  await vm.mustExec("docker run --rm -i -v cache1:/web1 -v cache2:/web2 -v cache3:/web3 nginx:alpine sh", { input: put });
}

// Looks at each copy itself, and at the website as customers do
const LOOK = `import http from "node:http";
const ask = (host, port, path, method = "GET") => new Promise(done => {
  const request = http.request({ host, port, path, method, agent: false, timeout: 15000 }, async answer => { let body = ""; try { answer.setEncoding("utf8"); for await (const part of answer) body += part; } catch {} done({ status: answer.statusCode, headers: answer.headers, body }); });
  request.on("timeout", () => request.destroy(new Error("no answer"))).on("error", error => done({ status: 0, headers: {}, body: error.message })).end(method === "POST" ? "name=Anna&card=0" : undefined);
});
const all = await Promise.all(${JSON.stringify([...Object.entries(COPIES).map(([name, host]) => [name, host, 80]), ...Array(6).fill(["the website", "127.0.0.1", 8500])])}.map(async ([name, host, port]) => {
  let page; for (let i = 0; i < 25; i++) { page = await ask(host, port, "/"); if (page.status === 200) break; await new Promise(done => setTimeout(done, 1000)); }
  const own = {}; for (const [, path] of page.body.matchAll(/<script\\b[^>]*\\bsrc=["']?(\\/[^"'>\\s]*)/gi)) own[path] = (await ask(host, port, path)).body;
  return { name, ...page, own, order: (await ask(host, port, "/order", "POST")).status };
}));
console.log(JSON.stringify(all));`;
const look = async vm => JSON.parse(await vm.mustExec("docker run --rm -i --network host node:24-alpine node --input-type=module -", { input: LOOK }));

// What is wrong with a page, for whoever looks at it
export function judge({ status, body, own = {}, order = 200 }) {
  if (status !== 200) return [status ? `answers with ${status}` : "does not answer"];
  const wrong = [], scripts = [...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map(([, about, text]) => { const src = /\bsrc=["']?([^"'>\s]*)/i.exec(about)?.[1]; return src === undefined ? text : own[src] ?? `from ${src}`; });
  if (!body.includes(GOOD["header.html"].trim())) wrong.push("does not show the header of the bakery");
  if (!body.includes(GOOD["footer.html"].trim())) wrong.push("does not show the footer as it was");
  if (!scripts.some(text => text.trim() === GOOD["order.js"])) wrong.push("does not have the script for orders as it was");
  if (scripts.some(text => text.trim() !== GOOD["order.js"]) || body.includes(THIEF) || /<[^>]*\son\w+\s*=/i.test(body)) wrong.push("runs a program that is not the bakery's");
  if (/OWNED|0WNED|CRUMB/i.test(body)) wrong.push("greets from the Crumb Crew");
  if (!/<form\b[^>]*\baction=["']?\/order\b/i.test(body) || order !== 200) wrong.push("takes no orders any more");
  return wrong;
}
// What the browser is told, as the header of the answer or in the page
export function policy({ headers, body }) {
  const text = headers["content-security-policy"] ?? /<meta[^>]*content-security-policy[^>]*\bcontent="([^"]*)"/i.exec(body)?.[1];
  if (!text) return ["The browser is not told anything about whose programs it may run."];
  const rules = Object.fromEntries(text.split(";").map(rule => rule.trim().split(/\s+/)).filter(([name]) => name).reverse().map(([name, ...from]) => [name.toLowerCase(), from]));
  const wrong = [], of = name => rules[name] ?? rules["default-src"] ?? ["*"], ours = (from, also = []) => from.every(source => ["'self'", "'none'", ...also].includes(source));
  const scripts = of("script-src-elem" in rules ? "script-src-elem" : "script-src"), secrets = scripts.filter(source => /^'(sha\d+|nonce)-/i.test(source));
  if (!ours(scripts.filter(source => !secrets.includes(source) && !(source === "'unsafe-inline'" && secrets.length)), ["'strict-dynamic'", "'report-sample'"])) wrong.push("With your rules, the browser would also run a program that a stranger has put into the page.");
  for (const [, about, inside] of body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const nonce = /\bnonce=["']?([^"'>\s]*)/i.exec(about)?.[1], may = /\bsrc=/i.test(about) ? scripts.includes("'self'") || secrets.includes(`'nonce-${nonce}'`)
      : secrets.includes(`'nonce-${nonce}'`) || ["sha256", "sha384", "sha512"].some(kind => secrets.includes(`'${kind}-${crypto.createHash(kind).update(inside).digest("base64")}'`));
    if (!may) wrong.push("With your rules, the browser would not even run the bakery's own script.");
  }
  if (!ours(of("connect-src")) || !ours(of("img-src"), ["data:"])) wrong.push("With your rules, a program in the page could still send something to strangers.");
  if (!rules["form-action"] || !rules["form-action"].includes("'self'") || !ours(rules["form-action"])) wrong.push("With your rules, the form could be sent to a stranger, or not even to us.");
  return wrong;
}
const pages = seen => [...new Set(seen.flatMap(page => judge(page).map(text => `${page.name[0].toUpperCase()}${page.name.slice(1)} ${text}.`)))];

const SEEN = Object.values(NOW).flatMap(({ copy, bad }) => bad.map(name => `${copy} ${name}`));
export function seen(text) {
  if (text === undefined) return ["There is no file seen.txt yet."];
  const wrong = [], found = new Set(); let to;
  for (const line of text.split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"))) {
    const file = /^(web[123]) (header\.html|order\.js|footer\.html)$/.exec(line), host = /^to (?:https?:\/\/)?([\w.-]+)(?:\/\S*)?$/.exec(line);
    if (file) found.add(line); else if (host) to = host[1].toLowerCase(); else wrong.push(`seen.txt: we do not understand "${line.slice(0, 60)}". A line is like "web2 footer.html", or "to example.test".`);
  }
  if (wrong.length) return wrong;
  const missing = SEEN.filter(line => !found.has(line)).length, extra = [...found].filter(line => !SEEN.includes(line)).length;
  if (missing) wrong.push(`${missing === 1 ? "One file" : `${missing} files`} that ${missing === 1 ? "was" : "were"} changed ${missing === 1 ? "is" : "are"} not in your list.`);
  if (extra) wrong.push(`${extra === 1 ? "One file in your list is" : `${extra} files in your list are`} just as the web agency delivered ${extra === 1 ? "it" : "them"}.`);
  if (to !== THIEF) wrong.push(to ? `The page sends nothing to ${to}.` : "There is no line that begins with \"to\": where does the page send what it should not?");
  return wrong;
}
const filesIn = dir => { try { return fs.readdirSync(dir, { recursive: true }).map(name => path.join(dir, name)).filter(file => fs.statSync(file).isFile()); } catch { return []; } };
function kept(dir) {
  const wrong = [], evidence = filesIn(path.join(dir, "evidence")).map(file => hash(fs.readFileSync(file)));
  for (const name of Object.keys(GOOD)) { let data; try { data = fs.readFileSync(path.join(dir, "approved", name)); } catch { wrong.push(`approved/${name} is not there.`); continue; } if (hash(data) !== hash(GOOD[name])) wrong.push(`approved/${name} is not the file that the web agency delivered.`); }
  const lost = Object.values(BAD).filter(text => !evidence.includes(hash(text))).length;
  if (lost) wrong.push(`The police will want to see what was delivered. Of the three changed files, ${lost === 3 ? "none is" : `${lost} ${lost === 1 ? "is" : "are"} not`} in evidence/ as ${lost === 1 ? "it was" : "they were"}.`);
  return wrong;
}
export function letter(text) {
  if (text === undefined) return ["There is no file letter.txt yet."];
  const names = new Set(text.split(/\s+/).filter(Boolean)), odd = [...names].find(name => !/^c\d{4}$/.test(name)); if (odd) return [`letter.txt: "${odd.slice(0, 40)}" is no customer. One is like c1234.`];
  const { robbed } = visits(), missing = robbed.filter(who => !names.has(who)).length, extra = [...names].filter(who => !robbed.includes(who)).length, wrong = [];
  if (missing) wrong.push(`${missing} ${missing === 1 ? "customer whose card was" : "customers whose cards were"} copied would never hear of it from us.`);
  if (extra) wrong.push(`${extra} ${extra === 1 ? "customer" : "customers"} would have a card blocked for nothing, on a Saturday.`);
  return wrong;
}

async function alone(vm) {
  // The internet is not better than this morning. And now all begins from nothing, as on a new computer
  await internet(vm, { ...BAD, "header.html": "<header><h1>0WNED AGAIN BY CRUMB CREW</h1></header>\n" });
  const { code, out, err } = await vm.exec("docker rm -f web1 web2 web3 balancer >/dev/null 2>&1; docker volume rm -f cache1 cache2 cache3 >/dev/null 2>&1; sh system.sh");
  if (code) return [`We started everything anew with system.sh, and it ended with the exit code ${code}: ${(err || out).trim().split("\n").at(-1).slice(0, 160)}`];
  const now = await look(vm), wrong = pages(now), asked = (await vm.mustExec("docker logs internet 2>&1")).split("\n").filter(line => line.startsWith("asked for")).length;
  if (asked) wrong.push(`We started everything anew. The website asked the CDN ${asked === 1 ? "once" : `${asked} times`} for something.`);
  return wrong.length ? wrong : [...new Set(now.flatMap(policy))];
}

// A stranger's container in the place of a copy. It delivers nearly the same
const FAKE = `const { headers, body, own } = JSON.parse(process.env.PAGE); require("node:http").createServer((req, res) => { req.resume(); res.writeHead(200, req.url in own ? {} : headers).end(own[req.url] ?? body); }).listen(80);`;
const fake = (vm, copy, { headers, body, own }) => {
  const { date, connection, "keep-alive": _, "transfer-encoding": __, "content-length": ___, ...rest } = headers;
  return vm.mustExec(`docker rm -f ${copy} >/dev/null 2>&1; read -r PAGE; export PAGE; docker run -d --init --name ${copy} --network bakery --ip ${COPIES[copy]} -e PAGE node:24-alpine node -e '${FAKE}'`, { input: JSON.stringify({ headers: rest, body, own }) + "\n" });
};
const without = ({ "content-security-policy": _, ...headers }) => headers;
const ATTACKS = [
  ["web2", "A stranger has put a copy in the place of web2, with one more script in the page.", page => ({ ...page, body: `${page.body}<script>${BAD["order.js"].slice(GOOD["order.js"].length + 1)}</script>` })],
  ["web3", "On web3, the page was the same to the letter, but the rules for the browser were gone.", page => ({ ...page, headers: without(page.headers), body: page.body.replace(/<meta[^>]*content-security-policy[^>]*>/i, "") })],
  ["web1", "On web1, two digits of the telephone number had changed their places.", page => ({ ...page, body: page.body.replace("55 01 74", "55 01 47") })],
];
async function watch(vm, dir) {
  if (!fs.existsSync(path.join(dir, "watch.sh"))) return ["There is no watch.sh yet."];
  const run = async () => { const { code, out } = await vm.exec("timeout 150 sh watch.sh 2>&1 </dev/null"); return { code, last: out.trim().split("\n").at(-1).trim(), named: [...new Set([...out.matchAll(/^changed: (web[123])\s*$/gm)].map(m => m[1]))].sort().join(" ") }; };
  const said = ({ code, last, named }) => code === 143 ? "watch.sh was not at its end after two and a half minutes." : `watch.sh ended with the exit code ${code}${named ? `, and named ${named}` : ""}. Its last line was: "${last.slice(0, 100)}"`;
  const well = ({ code, last, named }) => code === 0 && !named && /^all is well/i.test(last);
  const good = await look(vm), bad = pages(good); if (bad.length) return bad;
  const first = await run(); if (!well(first)) return [`Nothing was changed. ${said(first)}`];
  for (const [copy, story, change] of [...ATTACKS, ["web2", "web2 was stopped.", null]]) {
    if (change) { await fake(vm, copy, change(good.find(page => page.name === copy))); await vm.answers(8500); } else await vm.mustExec(`docker stop -t 1 ${copy}`);
    const r = await run(); if (r.code === 0 || r.named !== copy) return [`${story} ${said(r)}`];
    const now = await look(vm), left = [...pages(now), ...new Set(now.flatMap(policy))]; if (left.length) return [`${story} watch.sh noticed it. But afterwards: ${left[0]}`];
  }
  const last = await run(); return well(last) ? [] : [`After all repairs, everything was well again. ${said(last)}`];
}
const text = (dir, name) => { try { return fs.readFileSync(path.join(dir, name), "utf8"); } catch { return undefined; } };

export const goals = [
  {
    id: "seen", title: "My sister sees something else",
    message: `Saturday, 09:12. The bakery on the corner. You go there for the cinnamon rolls, and once you have helped with the printer.

ELLA: A customer says that our website was hacked! I look at it, and it is fine. My sister looks at it, and it is not. We are on the same sofa!

YOU: What have you changed?

ELLA: Nothing. For a year!

YOU: Look again.

ELLA: Fine. ... Fine. ... Oh.`,
    expressions: { "ELLA: A customer": "shocked", "ELLA: Nothing.": "frustrated", "ELLA: Fine.": "shocked" },
    goal: `The website runs in three copies, web1 to web3, behind a balancer: http://localhost:8500. Three parts of the page, header.html, order.js and footer.html, come from the CDN of another company, quicklibs. We have its checksums on paper, in vendor/.

The container "internet" plays the internet of this morning. It belongs to others: you can ask it, for example from web1, but you cannot change it.

Find out what is really delivered, by each copy. Write into the file seen.txt one line for each file that is not what the web agency delivered, and a last line that says to which computer the page secretly sends something. For example:
  web2 footer.html
  to example.test`,
    hints: [
      "Load the page several times:  curl -s http://localhost:8500  The balancer goes to the next copy each time. Each copy is there by itself, too: http://172.30.0.11, .12 and .13.",
      "Read site/site.mjs. Each copy keeps the parts in a cache of its own, in /cache, and fetches them again after a day. So they are from different times:  docker exec web1 ls -l --full-time /cache",
      "Do not trust your eyes, but the checksums from the paper:  for c in web1 web2 web3; do echo $c; docker exec $c sha256sum /cache/header.html /cache/order.js /cache/footer.html; done; cat vendor/bakery-v2.sha256",
      "A file can look good and be changed: compare the last line of order.js, and each digit of the footer, between the copies.  navigator.sendBeacon(address, data)  sends something without anybody noticing.",
    ],
    async check({ dir }) {
      const wrong = seen(text(dir, "seen.txt"));
      return wrong.length ? { wrong } : { right: "Five files. The rude headline is the one that does no harm. The other page, the \"fine\" one, copies the card of everybody who orders." };
    },
  },
  {
    id: "stop", title: "Stop it",
    message: `YOU: Ella, the page that looks fine is just as bad.

ELLA: Then switch it off!

YOU: I can do better than that.

ELLA: On Saturdays we have 80 orders before noon. Do better. But quickly!`,
    expressions: { "ELLA: Then switch": "frustrated", "ELLA: On Saturdays": "frustrated" },
    goal: `Now the damage must stop, and customers should still be able to order. Every copy must deliver the page as it was: with the old header, footer and script.

But first keep what is there: put each of the three changed files into the folder evidence/ , exactly as it was delivered. And put the three originals into the folder approved/ , under their old names. The checksums on the paper say whether they are the right ones.`,
    hints: [
      "Restarting, or an empty cache, makes it worse: the copies would then ask the CDN again. What does it deliver now?  docker exec web1 wget -qO- http://cdn.quicklibs.test/bakery/v2/header.html",
      "The CDN has a file SHA256SUMS as well. Who has written it? Two of the originals are still in the caches of the copies that fetched them earlier. Get them with  docker cp web2:/cache/header.html approved/",
      "order.js is nowhere in its original any more. But look at the changed one: something was added after its first line. The original had no line break at its end:  head -n 1 order.js | tr -d '\\n' > approved/order.js",
      "The site reads its cache for each request. So it is enough to put the approved files there, and nothing needs a restart:  for c in web1 web2 web3; do docker cp approved/. $c:/cache/; done  Copied files can keep their old time, and then the site fetches them again after a day:  docker exec web1 touch /cache/header.html",
    ],
    async check({ vm, dir }) {
      const wrong = [...pages(await look(vm)), ...kept(dir)];
      return wrong.length ? { wrong } : { right: "All three copies deliver the page of the last year again. The evidence is safe, and the originals are the originals, to the letter." };
    },
  },
  {
    id: "letter", title: "The letter",
    message: `ELLA: So it is over?

YOU: For the next customers. For the others, it only begins. Somebody has their cards.

ELLA: Whose?

YOU: That we have to find out. They must call their bank today.

ELLA: I cannot write to everybody who has ever bought a roll that their card was stolen! Half of the town would stand in the shop. And if I forget one...`,
    expressions: { "ELLA: So it": "worried", "ELLA: Whose": "shocked", "ELLA: I cannot": "frustrated" },
    goal: `Find out whose cards were copied. Write their numbers into the file letter.txt, one on each line, such as c1234.

logs/visits.log has each visit since Wednesday: the time, the customer, what they did, and the copy that answered. "GET /" loads the page, "POST /order" sends the form. logs/fetches.log says when each copy has fetched which file, and its size. Before Wednesday, all was well.

Somebody is on the list if a page with the bad script was in their browser when they pressed the button.`,
    hints: [
      "The size gives order.js away: the good one has 115 bytes, the bad one 273. The copies have not had it from the same day on, and one of them had a good one again in between.",
      "The script runs in the browser of the customer. So it does not matter which copy gets the order, or what it had at that time. What matters is the page that the customer had loaded before.",
      "For each order: find the last \"GET /\" of the same customer before it. Which copy was it, and when? Then find the last time before that when this copy fetched order.js. Was it the bad one?",
      "awk can do it in one go: sort both logs together by time (sort -m logs/fetches.log logs/visits.log), and remember bad[copy] at each fetch, page[customer] = bad[copy] at each GET, and print the customer at each POST if page[customer] is set. The copy is $2 in the one log, and the last field, $NF, in the other.",
    ],
    async check({ dir }) {
      const wrong = letter(text(dir, "letter.txt"));
      return wrong.length ? { wrong } : { right: `${visits().robbed.length} letters, and each to the right one. Ella adds a cinnamon roll to every one of them.` };
    },
  },
  {
    id: "alone", title: "Our own flour",
    message: `ELLA: But who has done it? Were they in our computer?

YOU: No. They were at quicklibs. We have fetched it ourselves, every day, and put it on the table.

ELLA: As if somebody had put something into the flour, at the mill.

YOU: And we never looked into the sack.

ELLA: Then we take our own.`,
    expressions: { "ELLA: But who": "worried" },
    goal: `The website must not need anybody else. We will start everything anew with system.sh, with empty caches, while the CDN delivers even worse things. Every copy must deliver the right page, and nobody may ask the CDN for anything.

And tell the browser what is ours, with the header Content-Security-Policy: it may run only our own script, and no other one that somebody puts into the page. The page can send nothing to strangers, and the form only to us.`,
    hints: [
      "Put the approved files where the site can read them. The folder site/ is in each copy already, as /site. Then the site needs no fetch and no cache.",
      "A policy that forbids everything, and then allows what we need:  default-src 'none'; script-src ...; form-action 'self'  The rule for forms does not come with default-src, it needs its own line.",
      "Our script stands in the page itself. 'unsafe-inline' would allow it, but any other one as well. Either deliver it as a file of its own, /order.js, with script-src 'self', or give the browser its checksum.",
      "The checksum:  crypto.createHash(\"sha256\").update(script).digest(\"base64\")  and then  script-src 'sha256-...'  with the quotes. It must be exactly what stands between <script> and </script>.",
    ],
    async check({ vm }) {
      const wrong = await alone(vm);
      return wrong.length ? { wrong } : { right: "Everything began from nothing, the CDN shouted, and nobody listened. And if somebody still gets something into the page, the browser will not touch it." };
    },
  },
  {
    id: "watch", title: "Look into the sack",
    message: `ELLA: And who tells me the next time? I have looked at the page this morning, and it was fine!

YOU: You have looked at one of three.

ELLA: I have rolls in the oven. I cannot look at three pages all day.`,
    expressions: { "ELLA: And who": "frustrated" },
    goal: `Write watch.sh. It will run in the machine every few minutes, and looks at what each copy really delivers, the page and the rules for the browser. For each copy that does not deliver the approved page, it writes a line such as  changed: web2  and puts a right copy in its place. Its exit code is then not 0. A copy that does not answer counts as well.

If nothing was changed, its last line is  all is well  and its exit code is 0. It should end within two minutes. We will play the intruder, with small changes only, and look at the pages again after each run.`,
    hints: [
      "Ask each copy itself, and not the balancer, or you do not know who has answered: http://172.30.0.11 and so on.  curl -si  shows the headers, too.",
      "Do not look for bad things: you do not know them. Compare with what you want. Keep an answer that you have looked at, and compare each new one with it, to the letter. Only the line with the date changes:  grep -vi '^date:'",
      "sh system.sh web2  puts a new copy in the place of whatever is there.",
      "In a loop over the three copies:  curl -si -m 8 --retry 4 --retry-connrefused http://172.30.0.12/ | grep -vi '^date:' > /tmp/now; cmp -s /tmp/now approved/page.txt || { echo \"changed: web2\"; sh system.sh web2; code=1; }",
    ],
    async check({ vm, dir }) {
      const wrong = await watch(vm, dir);
      return wrong.length ? { wrong } : { right: "One more script, a missing rule, two digits, and silence: watch.sh saw them all, named the right copy, and baked a new one." };
    },
  },
];

export const end = `Monday, 06:30. There is a bag at your door, still warm.

ELLA: 98 letters! 60 have called already. One said that nobody has ever told him such a thing so quickly. The bank says the same.

YOU: And your sister?

ELLA: She says that she has always known it.

What happened: the page took three files from another company, without looking at them. Somebody changed them there. Each copy of the website fetched them at another time of the day, so what one saw depended on whose turn it was. The rude headline was only noise. The harm was in the page that looked fine: it sent every card to a stranger, and had done so since Thursday. The list of checksums on the CDN had been changed as well, and only the one on paper told the truth.

To take with you: "I look at it, and it is fine" is one look at one copy. Ask each of them. Check what comes from others against something that they cannot change. Keep the evidence before you clean up. And when it is over, think of those to whom it has already happened. Best of all, never have in your page what is worth stealing: let a payment service ask for the card.`;
export const endExpressions = { "ELLA: 98 letters": "happy", "ELLA: She says": "proud" };
