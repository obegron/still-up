// SPOILERS. The story, the hints and the checks of level leak. Play it first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHOP = "http://127.0.0.1:8300", HOUR = 120;   // seconds of an hour in the test shop
const original = name => fs.readFileSync(fileURLToPath(new URL(`../files/shop/${name}`, import.meta.url)), "utf8");

// The images need the internet, so they are made before the clock moves. The database needs its time too, so both at once
export async function prepare(vm) {
  await vm.mustExec("docker build -q -t lamps shop && docker build -q -t lamps-visitors visitors & sh system.sh db; wait");
}

// ---- 1: a model of the old program ----
const ARTICLES = Array.from({ length: 2000 }, (_, i) => [i + 1, `lamp ${i + 1}`, (i + 1) % 90 + 10]);
const isInt = text => /^\s*[+-]?\d+\s*$/.test(text) && Math.abs(Number(text)) < 2 ** 31;
export function found(q, max) {   // what the database finds: q can have the wildcards % and _
  const like = new RegExp(`^${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".")}`);
  return ARTICLES.filter(([, name, price]) => price <= max && like.test(name)).slice(0, 200);
}
// What runs out when one kind of request comes again and again. {n} is another number each time
export function usesUp(request) {
  const [where, query = ""] = request.replaceAll("{n}", "1234").split("?"), changes = request.includes("{n}");
  const asked = new Map(); for (const [name, value] of new URLSearchParams(query)) if (value && !asked.has(name)) asked.set(name, value);
  const often = 5000, heavy = bytes => bytes * often > 4e6 ? "log" : undefined;
  if (where.startsWith("/article/")) return isInt(where.split("/")[2]) ? undefined : "connections";
  if (where === "/search" && asked.has("q")) {
    const max = asked.get("max") ?? "1000";
    if (!isInt(max) || asked.get("q").includes("\0")) return "connections";
    return changes ? "memory" : heavy(200 + JSON.stringify(found(asked.get("q"), Number(max))).length);
  }
  // The log gets the whole basket each time, and it has one article more each time
  if (where === "/basket" && asked.has("user") && isInt(asked.get("add") ?? "") && !/user=[^&]*\{n\}/.test(request)) return heavy(often / 2 * (asked.get("add").length + 2));
  return undefined;
}

// ---- 2 to 4: the running shop ----
// Sends requests, four at a time, and counts the answers by their code. 000 is no answer at all
// $x is a long word, for addresses as long as those that advertisers like
async function send(vm, requests) {
  const script = `x=$(head -c 12000 /dev/zero | tr '\\0' a)\n${requests.map(r => `curl -s -m 30 -Z --parallel-max 4 -o /dev/null -w '%{http_code}\\n' "${SHOP}${r}"`).join("\n")}`;
  const { out } = await vm.exec("docker run --rm -i --network host --entrypoint sh nginx:alpine -c 'sh | sort | uniq -c'", { input: script });
  const codes = Object.fromEntries([...out.matchAll(/(\d+) (\d{3})$/gm)].map(m => [m[2], Number(m[1])]));
  const failed = Object.entries(codes).reduce((sum, [code, n]) => sum + (code === "000" || code >= "500" ? n : 0), 0);
  return { codes, failed, good: codes[200] ?? 0 };
}
const psql = (vm, query) => vm.exec("docker exec -i db psql -At -U postgres", { input: query });
const list = answer => { try { const all = JSON.parse(answer.body); return Array.isArray(all) ? all : undefined; } catch { return undefined; } };
const ids = rows => rows?.map(row => row[0]).sort((a, b) => a - b).join();
// The start of the container api, which changes when it dies and comes back
const born = async vm => (await vm.exec("docker inspect -f '{{.State.Running}} {{.Id}} {{.State.StartedAt}} {{.RestartCount}}' api")).out.trim();
const alive = state => state.startsWith("true ");

// No visitors while we look, so that all we see is ours
async function alone(vm, work) {
  await vm.exec("docker exec visitors touch /tmp/closed; sleep 2");
  try { return await work(); } finally { await vm.exec("docker exec visitors rm -f /tmp/closed"); }
}
// An earlier check that was stopped in the middle can have left the old program in the place of the player's
const YOURS = "api-yours";
const putBack = vm => vm.exec(`docker rm -f still-up-load; if docker inspect ${YOURS}; then docker rm -f api; docker rename ${YOURS} api; docker start api; fi`);

// Is it still the same shop, with the same limits?
async function shop(vm) {
  await putBack(vm);
  const wrong = [];
  if (!alive(await born(vm))) return ["The container api does not run. `sh system.sh api` starts it."];
  const [first] = await vm.web([`--retry 8 --retry-delay 1 --retry-all-errors ${SHOP}/article/7`]);
  if (first.code !== "200") return [`The shop does not show article 7: ${SHOP}/article/7 gives ${first.code === "000" ? "no answer" : first.code}. \`sh system.sh api\` starts it again.`];
  const [cheap, dear, letter] = await vm.web(["max=20", "max=60", "max=60&newsletter=5"].map(end => `'${SHOP}/search?q=lamp+12&${end}'`));
  if (list(first)?.[0]?.[1] !== "lamp 7") wrong.push("The answer for /article/7 is not lamp 7 any more. The answers must look as before.");
  if (ids(list(cheap)) !== ids(found("lamp 12", 20)) || [dear, letter].some(a => ids(list(a)) !== ids(found("lamp 12", 60)))) wrong.push("A search does not find the right lamps any more. We looked for lamp 12, up to a price of 20, and then of 60.");
  const { out } = await vm.exec(`docker inspect -f 'memory {{.HostConfig.Memory}}' api; docker exec api df -k /var/log/shop | awk 'NR == 2 { print "room", $2 }'; echo "places $(docker exec db psql -At -U postgres -c 'show max_connections')"`);
  const limit = name => Number(out.match(new RegExp(`^${name} (\\d+)$`, "m"))?.[1] ?? 0);
  if (!limit("memory") || limit("memory") > 100 * 2 ** 20) wrong.push("The container api may use more than 100 MB of memory. The real shop has no more.");
  if (!limit("room") || limit("room") > 12 * 1024) wrong.push("The folder /var/log/shop in the container api is gone, or bigger than 12 MB. The real shop has no more.");
  if (!limit("places") || limit("places") > 30) wrong.push("The database does not answer, or allows more than 30 connections. The real one does not.");
  return wrong;
}

// Requests that make no sense, and then ordinary ones
async function strangers(vm) {
  const odd = await send(vm, ["/article/lamp-[1-35]", "/search?q=lamp&max=cheap[1-35]", "/article/99999999999[1-35]"]), after = await send(vm, ["/article/[1-20]"]);
  if (after.good < 20) return ["We sent 105 requests that make no sense: old links such as /article/lamp-7, a highest price that is no number, and numbers that are far too large. After that, visitors could not open ordinary articles any more."];
  return odd.failed ? ["Some requests that make no sense get an answer of 500 or more, or none: old links such as /article/lamp-7, a highest price that is no number, or numbers that are far too large. That says that the shop is broken. It is only the question."] : [];
}
const used = async vm => Number((await vm.exec("docker exec api df -k /var/log/shop | awk 'NR == 2 { print $3 }'")).out);

// Weeks in a minute. What fills up only slowly gets help from us
async function month(vm) {
  const start = await born(vm), wrong = await strangers(vm);
  if (wrong.length) return wrong;
  const gone = async (what, answers) => {
    const now = await born(vm);
    if (!alive(now)) return [`${what} Then the container api died.`];
    if (now !== start) return [`${what} Then the container api died, and was started again.`];
    return answers.failed ? [`${what} ${answers.failed} of them got an error, or no answer.`] : undefined;
  };
  // How much of an address goes into the log? If it is all, then our long addresses fill it
  const before = await used(vm); await send(vm, ["/article/7?from=$x"]);
  const whole = await used(vm) - before >= 8;
  // 51 different questions, but 2244 different addresses. Each leaves 44 KB in the old program, which has room for 1760
  const readers = await send(vm, ["/search?q=lamp+1&newsletter=[1-44]&max=[40-90]&from=$x"]);
  let bad = await gone("We were 2244 readers of the newsletter.", readers); if (bad) return bad;
  const weeks = "We let the shop write as much into its log as in some weeks.";
  if (!whole) {
    let done = false; const sent = [];
    const filler = vm.exec(`docker exec api sh -c 'cd /var/log/shop && for i in $(seq 28); do f=$(ls -t | head -n 1); { head -c 524287 /dev/zero | tr "\\0" x; echo; } >> "$f"; sleep 0.4; done'`).then(() => done = true);
    while (!done) sent.push(await send(vm, ["/article/[1-60]"]));
    await filler; sent.push(await send(vm, ["/article/[1-30]"]));
    bad = await gone(weeks, { failed: sent.reduce((sum, s) => sum + s.failed, 0) }); if (bad) return bad;
  }
  // And does it still tell what happens?
  const mark = `still-up-${Math.random().toString(36).slice(2, 10)}`; await send(vm, [`/article/8?from=${mark}`]);
  if ((await vm.exec(`docker exec api sh -c 'for i in 1 2 3 4 5; do grep -rqF ${mark} /var/log/shop && exit 0; sleep 1; done; exit 1'`)).code) return [`${weeks} After that, a new request was not written down in /var/log/shop any more.`];
  return [];
}

async function baskets(vm) {
  const me = `test-${Math.random().toString(36).slice(2, 8)}`, basket = user => `'${SHOP}/basket?user=${user}'`, wrong = [];
  const adds = Array.from({ length: 12 }, (_, i) => 101 + i);
  await vm.web([7, 7, 9].map(n => `'${SHOP}/basket?user=${me}&add=${n}'`));
  await vm.web([`-Z --parallel-immediate '${SHOP}/basket?user=${me}-family&add=[101-112]'`]);
  const look = async when => {
    const [mine, family] = (await vm.web([`--retry 20 --retry-delay 1 --retry-all-errors ${basket(me)}`, basket(`${me}-family`)])).map(list);
    if (mine?.join() !== "7,7,9") wrong.push(`${when}: we had put the articles 7, 7 and 9 into a basket. In it is now: ${mine ? mine.join(", ") || "nothing" : "no list, but an error"}.`);
    else if (family?.slice().sort((a, b) => a - b).join() !== adds.join()) wrong.push(`${when}: a family shares one basket, and put 12 articles into it at the same moment. In it are now: ${family?.length ?? "none, but an error"}.`);
    return !wrong.length;
  };
  if (!await look("Before any restart")) return wrong;
  await vm.exec("docker restart -t 3 api"); if (!await look("After a restart")) return wrong;
  const again = await vm.exec("sh system.sh api"); if (again.code) return [`\`sh system.sh api\` does not work: ${(again.err || again.out).trim().split("\n").at(-1)}`];
  if (!await look("After `sh system.sh api`, which makes a new container")) return wrong;
  await send(vm, [`/basket?user=${me}&add=lamp-[1-40]`]);
  if (!await look("Somebody put 40 things into a basket that are no numbers")) return wrong;
  return strangers(vm);   // the first repair is still there
}

// Runs forecast.sh of the player, and gives the things that it warns of
async function forecast(vm) {
  const from = Date.now(), { code, out, err } = await vm.exec("timeout 60 sh forecast.sh"), seconds = (Date.now() - from) / 1000;
  const lines = out.split("\n").map(line => line.trim()).filter(Boolean);
  return { code, lines, seconds, err: err.trim().split("\n").at(-1), named: new Set(lines.map(line => line.match(/^\W*(connections|log|memory)\b/i)?.[1].toLowerCase()).filter(Boolean)) };
}
const LOAD = "docker run -d --name still-up-load --network host --entrypoint curl nginx:alpine -s -m 20 -o /dev/null";
const BUILD = () => `docker build -q -t still-up-old - <<'END'
${original("Dockerfile").replace("COPY api.py /", () => `RUN echo ${Buffer.from(original("api.py")).toString("base64")} | base64 -d > /api.py`)}END`;
const OLD = `docker rm -f api; docker run -d --name api --network lamps -p 8300:80 -e DB="host=db user=postgres password=shop" --memory 100m --memory-swap 100m --tmpfs /var/log/shop:size=12m still-up-old`;

async function warnings(vm, dir) {
  if (!fs.existsSync(path.join(dir, "forecast.sh"))) return ["There is no file forecast.sh yet."];
  const slow = f => f.seconds > 40 ? [`forecast.sh took ${f.seconds.toFixed(0)} seconds. It may look for 30.`] : undefined;
  // A healthy shop with its visitors, and with more connections than usual, but no more and more
  const holder = "docker exec db pkill -f 'pg_[s]leep' ; docker exec db psql -U postgres -c \"select pg_terminate_backend(pid) from pg_stat_activity where query like '%pg_sleep%' and pid <> pg_backend_pid()\"";
  await vm.exec(`n=$(docker exec db psql -At -U postgres -c "select 17 - count(*) from pg_stat_activity where backend_type = 'client backend'"); for i in $(seq $n); do docker exec -d db psql -U postgres -c 'select pg_sleep(100)'; done; sleep 2`);
  let calm; try { calm = await forecast(vm); } finally { await vm.exec(holder); }
  if (slow(calm)) return slow(calm);
  if (calm.lines.length) return [`The repaired shop is well, with all its visitors. 17 of 30 connections were in use, all the time. forecast.sh rang the telephone anyway: ${calm.lines[0].slice(0, 200)}`];
  if (calm.code) return [`The repaired shop is well, and forecast.sh printed nothing. But its exit code is ${calm.code}, not 0.${calm.err ? ` It says: ${calm.err.slice(0, 200)}` : ""}`];

  await vm.mustExec(BUILD());
  const wrong = [], judge = (what, f, must) => {
    const missing = must.filter(name => !f.named.has(name)), extra = [...f.named].filter(name => !must.includes(name));
    if (slow(f)) wrong.push(...slow(f));
    if (missing.length) wrong.push(`${what} forecast.sh has no line that begins with ${missing.join(" or with ")}.${f.lines.length ? ` It says: ${f.lines[0].slice(0, 200)}` : " It said nothing."}`);
    else if (!f.code) wrong.push(`${what} forecast.sh said so, but its exit code is 0.`);
    if (extra.length) wrong.push(`${what} forecast.sh also warned of ${extra.join(" and ")}, where nothing was wrong.`);
  };
  await alone(vm, async () => {
    await vm.exec(`docker stop -t 3 api; docker rename api ${YOURS}`);
    try {
      await vm.mustExec(OLD); await vm.web([`--retry 20 --retry-delay 1 --retry-all-errors ${SHOP}/article/7`]);
      await send(vm, ["/article/lamp-[1-4]"]); await vm.exec(`${LOAD} --rate 24/m '${SHOP}/article/lamp-[5-200]'`);
      judge("We put the old program back, and only old links came, one every few seconds. Half an hour of the shop later, no connection would have been free.", await forecast(vm), ["connections"]);
      if (wrong.length) return;
      await vm.exec("docker rm -f still-up-load; docker restart -t 1 api"); await vm.web([`--retry 20 --retry-delay 1 --retry-all-errors ${SHOP}/article/7`]);
      await send(vm, ["/search?q=lamp+1&max=90&newsletter=[1-400]&from=$x"]); await vm.exec(`${LOAD} --rate 12/s '${SHOP}/search?q=lamp+1&max=90&newsletter=[401-9999]'`);
      judge("We put the old program back, and only readers of the newsletter came. Within an hour or two of the shop, both its log and its memory would have been full.", await forecast(vm), ["log", "memory"]);
    } finally { await putBack(vm); }
  });
  return wrong;
}

const limits = "The limits stay as they are: the container api has 100 MB of memory, its folder /var/log/shop 12 MB, and the database 30 connections. The real shop has no more.";
export const goals = [
  {
    id: "causes", title: "It always dies in the afternoon",
    message: `Not Nordlys Parcels this time. Astrid sells lamps, on the internet, from an old barn. Tuesday 9 February, 08:50.

ASTRID: The search of my shop dies, some hours after each start. In the morning all is well. In the afternoon, nobody finds a lamp. And the error is not always the same one!

EMIL: I am her son. I made it start again every three hours, by itself. That works. But then everybody loses their basket.

ASTRID: Last week somebody gave the database more connections, for a lot of money. It lived a little longer, and then it died of something else.

EMIL: This here is our test shop, not the real one. You can break it as often as you like. Its visitors do what the real ones do, but 30 times as fast. So an hour takes two minutes, and "in the afternoon" is after about four of them.`,
    expressions: { "EMIL: I am her": "proud", "ASTRID: The search": "frustrated", "ASTRID: Last week": "worried" },
    goal: `More than one thing in this shop runs out, sooner or later. Find out what, and which kind of request uses it up. Look at the running shop, at the program in shop/, and at what the visitors ask for.

Write one line for each thing that runs out into the file causes.txt: a request that uses it up, when that same request comes again and again to a shop that has just been started. Just its address, as in the program visitors/visitors.py. Where it needs another number each time, write {n}. So lines look like this:
  /article/7
  /basket?user=u{n}

docker logs -f visitors  shows how the visitors are. When the shop is dead,  sh system.sh api  starts it again.`,
    hints: [
      "Let it die, and then ask it why:  docker logs --tail 20 api  Start it again, and measure every half minute what grows. A shop needs memory, room for its files, and connections to its database:  docker stats --no-stream api ,  docker exec api df -h /var/log/shop ,  docker exec db psql -U postgres -c 'select count(*) from pg_stat_activity'",
      "Those are the three things. Now take the visitors away (docker stop visitors), start api again, and send only one kind of request, a hundred times. In the machine:  for i in $(seq 100); do wget -qO- 'http://127.0.0.1:8300/article/7' >/dev/null; done  Which of the three numbers has changed?",
      "The visitors have five kinds of requests. One of them is rare, and gets an error. In shop/api.py, follow what query() does with its connection when the database says no.",
      "results in shop/api.py remembers answers, and never forgets one. When is a question new for it, although the answer is an old one? And the journal: what does it write for each request, and how long is that for a search?",
      "One solution, in three lines:  /article/lamp-{n}  and  /search?q=lamp&newsletter={n}  and  /search?q=lamp",
    ],
    check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "causes.txt"), "utf8"); } catch { return { wrong: ["There is no file causes.txt yet."] }; }
      const lines = text.split("\n").map(line => line.trim().replace(/^GET\s+/, "").replace(/^https?:\/\/[^/]+/, "")).filter(line => line && !line.startsWith("#"));
      if (!lines.length) return { wrong: ["causes.txt is empty."] };
      const odd = lines.find(line => !/^\/\S*$/.test(line)); if (odd) return { wrong: [`In causes.txt, this line is no address of the shop, such as /article/7: ${odd.slice(0, 80)}`] };
      const results = lines.map(line => [line, usesUp(line)]), wrong = results.filter(([, what]) => !what).map(([line]) => `Thousands of these, and a new shop is almost as healthy as before: ${line.slice(0, 80)}`);
      const things = new Set(results.map(([, what]) => what).filter(Boolean));
      if (things.size < 3 && !wrong.length) wrong.push(things.size < results.length ? "Two of your lines use up the same thing, and something else runs out too." : "Each of your lines uses up something. But if you repaired only that, the shop would still die, a little later.");
      return wrong.length ? { wrong } : { right: "Three things, and any one of them is enough. First no connection to the database is free, after some four hours. If only that is repaired, the log is full an hour or two later. And after that, the memory." };
    },
  },
  {
    id: "month", title: "A whole month",
    message: `EMIL: Three! No wonder that it was never the same error. And I thought that computers get tired.

ASTRID: Can you repair it so that it lives a month? Without anybody who starts it again at night?

EMIL: And no bigger machine, please. The last bill was enough. And I do need that log: when a customer calls, I look up what they did.`,
    expressions: { "EMIL: And no bigger": "worried", "EMIL: Three!": "shocked", "ASTRID: Can you": "worried" },
    goal: `Repair the program in shop/ so that it could run for a month, and put it online:  sh system.sh api

${limits} The answers stay the same, too. The log in /var/log/shop still tells of each request, with its address, at least for the last while. And an old link such as /article/lamp-7 may get an error, but not one of 500 or more.

We will send weeks of visitors within a minute or so. The baskets are for later.`,
    hints: [
      "Three repairs, one for each line in causes.txt. The rule is the same for all: whatever the program keeps needs an end. Which end has each of the three?",
      "The connection: Python has try and finally. What stands in finally happens in any case, also when the database refuses the question. So there it goes back to the others.",
      "The memory: the number of the newsletter does not change the answer, so it does not belong to the question. Remember by q and max. And even then, forget something when there are more than, say, 100 answers.",
      "The log: the size of the answer says as much as the whole answer. But small lines fill a folder too, only later. Python can begin a new file and delete the oldest:  logging.handlers.RotatingFileHandler(\"/var/log/shop/requests.log\", maxBytes=2_000_000, backupCount=1)",
      "In query():  try: return db.execute(sql, values).fetchall()  finally: ready.append(db)  and at_work can go. In search(address):  key = asked[\"q\"][0], asked.get(\"max\", [\"1000\"])[0]  and  if len(results) > 100: results.clear()  before a new one is kept. Return the answer itself, not results[key]: several visitors come at the same time, and another one can have emptied it just now. For the log:  journal = logging.getLogger(\"requests\"); journal.setLevel(logging.INFO); journal.addHandler(...)  with the handler of the last hint, then  journal.info(json.dumps({... \"bytes\": len(json.dumps(answer))}))",
    ],
    async check({ vm }) {
      const wrong = await shop(vm); if (wrong.length) return { wrong };
      const bad = await alone(vm, () => month(vm));
      return bad.length ? { wrong: bad } : { right: "2244 readers of the newsletter, 105 strange requests, and more log than the folder has room for. It is still the same container, and it has not lost a single answer." };
    },
  },
  {
    id: "baskets", title: "Seven lamps for the barn dance",
    message: `ASTRID: It runs since this morning, and nobody has touched it! So Emil can take away his restarts.

EMIL: Already done. But one day I will bring a new version, and then it starts again after all. Yesterday a woman had seven lamps in her basket, for a dance in a barn. Then came my restart. She has not come back.

ASTRID: And families share a basket, you know. They all sit on the sofa, each with a telephone.`,
    expressions: { "EMIL: Already done": "frustrated", "ASTRID: It runs": "happy" },
    goal: `A basket must survive a restart of the container api, and also a new container:  sh system.sh api

The addresses stay the same: /basket?user=u1&add=7 puts article 7 into the basket of u1, and /basket?user=u1 shows it, as a list in the order in which things came in. When several people put something into the same basket at the same moment, nothing may be lost.

All that you have repaired must stay repaired.`,
    hints: [
      "Where are the baskets now? In a variable of the program, and that ends with the program. What in this system is still there when api is replaced?",
      "The database. It needs a new table, with one line for each article in a basket: who, and what. A number that counts up by itself keeps the order.",
      "init.sql runs only when the database is new, so a table that you add there does not appear in the one that runs. Let the program make it when it starts:  create table if not exists ...  Or make it by hand, with psql in the container db.",
      "One line for each article also helps the family: each only adds a line, and nobody writes over the list of another. If you read the whole list, change it and write it back, two at the same moment lose something.",
      "At the start:  ready[0].execute(\"create table if not exists baskets (id serial primary key, visitor text, article int)\")  In basket():  if article: query(\"insert into baskets (visitor, article) values (%s, %s::int) returning id\", user, article)  and then  return [row[0] for row in query(\"select article from baskets where visitor = %s order by id\", user)]",
    ],
    async check({ vm }) {
      const wrong = await shop(vm); if (wrong.length) return { wrong };
      const bad = await alone(vm, () => baskets(vm));
      return bad.length ? { wrong: bad } : { right: "We started it again, and replaced it. The basket has the same lamps as before, and the family has all twelve of theirs." };
    },
  },
  {
    id: "forecast", title: "Before, not after",
    message: `ASTRID: One more thing. Emil has a page on the wall where everything is green. It is always green! It was green until the very moment that the shop was dead.

EMIL: It asks whether the shop is alive. And it was, each time. Until it was not.

ASTRID: I do not want to hear that it is dead, I hear that from my customers. I want to hear that it will be dead at four o'clock. While I still have time to drink my coffee.`,
    expressions: { "EMIL: It asks": "worried", "ASTRID: One more": "frustrated", "ASTRID: I do not": "frustrated" },
    goal: `Write forecast.sh, which looks at the running shop from outside:  sh forecast.sh; echo "exit code $?"

It looks for at most 30 seconds. For each thing that will be full within the next two hours of the shop (that is four minutes here), if it goes on like this, it prints one line that begins with its name: connections, log or memory. Then its exit code is not 0.

When nothing will be full so soon, it prints nothing, and ends with 0. Something that is well used but does not grow is no reason to call.

It runs in the machine, which has sh, awk and docker. The containers are called api and db. ${limits} We will try it with your shop, and with the old program in its place, which takes about two minutes.`,
    hints: [
      "One look tells how much is used. When will it be full? For that you need two looks, and the time between them.",
      "(limit - used now) / (used now - used before) * seconds between the looks  is the time that is left. When nothing has grown, there is no end.",
      "Three numbers from outside:  docker exec db psql -At -U postgres -c \"select count(*) from pg_stat_activity where backend_type = 'client backend'\"  and  docker exec api df -k /var/log/shop | awk 'NR == 2 { print $3 }'  and  docker exec api cat /sys/fs/cgroup/memory.current  (in bytes)",
      "20 seconds between two looks are good. If they are only a few, one single new connection looks like the end of the world.",
      "look() { echo $(docker exec db psql ...) $(docker exec api df ...) $(docker exec api cat ...); }  a=$(look); sleep 20; b=$(look)  and then  echo $a $b | awk '{ split(\"connections log memory\", name); split(\"30 12288 104857600\", limit); for (i = 1; i <= 3; i++) { grown = $(i + 3) - $i; if (grown > 0 && (limit[i] - $(i + 3)) / grown * 20 < 240) { print name[i], \"will be full soon\"; bad = 1 } } exit bad }'",
    ],
    async check({ vm, dir }) {
      const wrong = await shop(vm); if (wrong.length) return { wrong };
      const bad = await warnings(vm, dir);
      return bad.length ? { wrong: bad } : { right: "It was silent while the shop was well. And with the old program, it said each time what would be full, while there was still time for a coffee." };
    },
  },
];

export const end = `ASTRID: It is four in the afternoon. Emil, look: people are buying lamps!

EMIL: I have taken down the green page. What do I put on the wall instead?

You tell him: how many connections are in use, how full the log is, and how much memory is left, each with the hour at which it will be full. Not how busy the processor is, and not how many requests come in: those looked fine until the end. And "alive" is a question for the past.

And be honest with Astrid. A test of some minutes finds what grows with each request. It does not find what grows a little each day, or what happens only at the end of a month. For that, there is forecast.sh, and it should run all the time.`;
export const endExpressions = { "EMIL: I have taken": "worried", "ASTRID: It is four": "happy" };
