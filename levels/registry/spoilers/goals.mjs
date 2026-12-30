// SPOILERS. The story, the hints and the checks of level registry. Play it first.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ALL = [1, 2, 3], sleep = ms => new Promise(done => setTimeout(done, ms));
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  // Eight megabytes of timetable, always the same ones, which cannot be packed
  const parts = []; let part = "timetable"; for (let i = 0; i < 250000; i++) parts.push(part = crypto.createHash("sha256").update(part).digest());
  fs.writeFileSync(path.join(dir, "app/data.bin"), Buffer.concat(parts)); fs.writeFileSync(path.join(dir, "app/version"), "1\n");
}
const each = (vm, command, options) => Promise.all(ALL.map(on => vm.exec(command, { ...options, on })));
const ASK = "curl -s -m 10 http://127.0.0.1:8080/";
// What each machine answers its passengers, asked several times
async function versions(vm, times = 6) {
  const all = await each(vm, `for i in $(seq ${times}); do ${ASK} || echo '{}'; sleep 0.1; done`);
  return all.map(({ out }) => [...new Set(out.trim().split("\n").map(line => { try { return JSON.parse(line).version ?? "nothing"; } catch { return "nothing"; } }))]);
}
const line = (vm, full) => vm.mustExec(`docker service update -q --detach=false ${full ? "--env-add FULL=yes" : "--env-rm FULL"} registry_line`);

export const ready = async vm => (await each(vm, `for i in $(seq 120); do ${ASK} && exit 0; sleep 1; done; exit 1`)).every(({ code }) => code === 0);
// The release of this afternoon. The line was full at that moment. Somebody has once pulled the site on machine 2 by hand, and
// somebody has cleaned up machine 3
export async function after(vm) {
  await vm.mustExec("for i in 1 2 3 4 5; do docker pull -q 127.0.0.1:5000/site:latest && exit 0; sleep 2; done; exit 1", { on: 2 });
  await line(vm, true); await vm.exec("docker image rm -f 127.0.0.1:5000/site:latest", { on: 3 });
  await vm.mustExec("sh release.sh 2");
  for (let i = 0; i < 30; i++) { await sleep(3000); if ((await versions(vm, 1)).join() === "2,1,nothing" && (await vm.exec("[ $(docker service ps shop_site --filter node=tinydock-3 --format '{{.CurrentState}}' | grep -c '^Rejected') -ge 3 ]")).code === 0) { await sleep(4000); await line(vm, false); return; } }
  throw new Error(`The release did not go wrong as it should: ${(await versions(vm, 1)).join()}`);
}

export function seen(text) {
  if (text === undefined) return ["There is no file machines.txt yet."];
  const wrong = [], said = {}; let who;
  for (const entry of text.toLowerCase().split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"))) {
    const machine = /^machine ([123]):? (?:version )?(\d+|nothing)$/.exec(entry), away = /^turned away by:? (?:the )?(\w+)$/.exec(entry);
    if (machine) said[machine[1]] = machine[2]; else if (away) who = away[1]; else wrong.push(`machines.txt: we do not understand "${entry.slice(0, 60)}".`);
  }
  if (wrong.length) return wrong;
  const right = { 1: "2", 2: "1", 3: "nothing" }, bad = ALL.filter(n => said[n] !== right[n]);
  if (bad.length) wrong.push(`${bad.length === 1 ? `Machine ${bad[0]} does` : `The machines ${bad.join(" and ")} do`} not give the passengers what you say.`);
  if (who !== "line") wrong.push(who ? `It is not ${who} that turned the machines away.` : "There is no line \"turned away by ...\".");
  return wrong;
}

// Passengers at each machine, who count what goes wrong
const CROWD = `const http = require("node:http"), bad = {}; let all = 0;
const ask = () => { const end = why => { all++; if (why) bad[why] = (bad[why] ?? 0) + 1; }; const r = http.get({ host: "127.0.0.1", port: 8080, agent: false, timeout: 30000 }, a => a.resume().on("end", () => end(a.statusCode === 200 ? "" : "an error")).on("error", () => end("half an answer"))); r.on("timeout", () => r.destroy(new Error())).on("error", () => end("no answer")); };
setInterval(ask, 300); process.on("SIGTERM", () => { console.log(JSON.stringify({ all, bad })); process.exit(); });`;
async function passengers(vm, work) {
  const start = await each(vm, `docker rm -f still-up-crowd >/dev/null 2>&1; docker run -d --init --name still-up-crowd --network host node:24-alpine node -e '${CROWD}'`); if (start.some(({ code }) => code)) throw new Error(`The passengers could not come: ${start.map(r => r.err).join()}`);
  let result, counts; try { await sleep(2000); result = await work(); await sleep(2000); } finally { counts = await each(vm, "docker stop -t 5 still-up-crowd >/dev/null; docker logs still-up-crowd; docker rm -f still-up-crowd >/dev/null"); }
  return { ...result, unhappy: counts.flatMap(({ out }, i) => { const { all, bad } = JSON.parse(out.trim().split("\n").at(-1)); return Object.entries(bad).map(([what, n]) => `${n} of ${all} passengers at machine ${i + 1} got ${what}`); }) };
}
// In a copy of the player's files, outside of their folder. The images in a shared registry folder stay where they are
const TRY = "/root/still-up-try";
async function release(vm, version, program) {
  await vm.mustExec(`rm -rf ${TRY}; mkdir -p ${TRY}; tar -C /mnt/host --exclude=blobs -cf - . | tar -C ${TRY} -xf -${program ? `; cat > ${TRY}/app/site.mjs` : ""}`, { input: program ?? "" });
  const { code, out, err } = await vm.exec(`cd ${TRY} && timeout 300 sh release.sh ${version} </dev/null; code=$?; cd /; rm -rf ${TRY}; exit $code`);
  return { code, said: code === 143 ? "release.sh had not ended after five minutes." : `release.sh ended with the exit code ${code}. Its last line was: "${(out.trim() || err.trim()).split("\n").at(-1).slice(0, 140)}"` };
}
const next = async vm => 1 + Math.max(2, ...(await versions(vm, 3)).flat().map(Number).filter(Number.isFinite));
const sent = async vm => Number((await vm.mustExec("docker service logs --raw registry_line 2>&1 | awk '/^sent/ { n += $2 } END { printf \"%d\", n }'")).trim());
const same = (now, wanted) => now.every(list => list.length === 1 && list[0] === String(wanted));
const tell = now => now.map((list, i) => `machine ${i + 1}: ${list.map(v => v === "nothing" ? v : `version ${v}`).join(" or ")}`).join(", ");

async function good(vm) {
  // The first one may cost more, as the way of the images can be new
  const n = await next(vm), first = await release(vm, n); if (first.code) return [`We made a release, version ${n}. ${first.said}`];
  if (!same(await versions(vm), n)) return [`We made a release, version ${n}. When release.sh had ended, not all passengers got it: ${tell(await versions(vm))}.`];
  const before = await sent(vm), { code, said, unhappy, now } = await passengers(vm, async () => { const r = await release(vm, n + 1); return { ...r, now: await versions(vm) }; }), wrong = [];
  if (code) return [`We made a second release, version ${n + 1}. ${said}`];
  if (!same(now, n + 1)) wrong.push(`We made a second release, version ${n + 1}. When release.sh had ended, the passengers got: ${tell(now)}.`);
  wrong.push(...unhappy.map(text => `During the release, ${text}.`));
  const size = await sent(vm) - before; if (size > 2e6) wrong.push(`Between the two releases, only the number of the version was changed. All the same, ${(size / 1e6).toFixed(0)} MB went through the line.`);
  return wrong;
}
const BROKEN = `import http from "node:http"; http.createServer((req, res) => res.writeHead(500).end("oops")).listen(80, () => console.log("ready"));`;
async function bad(vm) {
  const wrong = [], n = await next(vm) - 1;
  if (!same(await versions(vm), n)) return [`Before we begin, all machines should have the same version. Now: ${tell(await versions(vm))}.`];
  const attempt = async (story, program) => {
    const { code, said, unhappy, now } = await passengers(vm, async () => { const r = await release(vm, n + 1, program); return { ...r, now: await versions(vm) }; });
    if (!code || code === 143) wrong.push(`${story} ${said}`);
    if (!same(now, n)) wrong.push(`${story} When release.sh had ended, the passengers got: ${tell(now)}. It should be version ${n} everywhere.`);
    wrong.push(...unhappy.map(text => `${story} ${text[0].toUpperCase()}${text.slice(1)}.`));
  };
  await attempt("We released a version that starts, but answers each passenger only with an error.", BROKEN); if (wrong.length) return wrong;
  await line(vm, true); try { await attempt("We released a good version while the line was full, and turned every download away."); } finally { await line(vm, false); }
  return wrong;
}
async function lost(vm) {
  const image = (await vm.mustExec("docker service inspect -f '{{.Spec.TaskTemplate.ContainerSpec.Image}}' shop_site")).trim(), id = image.split("@")[1], wrong = [], V2 = "http://127.0.0.1:5000/v2";
  // Just after a move, a machine can still look for the registry at its old place. No answer is not a wrong one: then we ask again
  const ask = async (what, on) => (await vm.exec(`for i in $(seq 30); do curl -s -m 10 ${what} && exit 0; sleep 1; done; exit 1`, { on })).out, tags = async on => JSON.parse(await ask(`${V2}/site/tags/list`, on) || "{}").tags?.sort().join();
  if (!id) return ["The timetable runs under a name that can mean another program tomorrow, and not under its digest (sha256:...)."];
  const old = await tags();
  await vm.mustExec("docker node update --availability drain tinydock-1");
  try {
    // What still runs on machine 1 for a moment does not count
    await vm.mustExec("for i in $(seq 60); do [ -z \"$(docker ps -q --filter label=com.docker.stack.namespace=registry)\" ] && exit 0; sleep 1; done; exit 1");
    const up = await vm.exec(`for i in $(seq 90); do curl -sf -m 5 -o /dev/null ${V2}/ && exit 0; sleep 2; done; exit 1`, { on: 2 });
    if (up.code) return ["Machine 1 went out of service. Three minutes later, the other two still had no registry."];
    const got = await ask(`-o /dev/null -w '%{http_code}' -H 'Accept: application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.oci.image.index.v1+json' ${V2}/site/manifests/${id}`, 2);
    if (!got.endsWith("200")) wrong.push("Machine 1 went out of service. A registry came up on another machine, but it does not have the version that the passengers use now.");
    else if (await tags(3) !== old) wrong.push("Machine 1 went out of service. The registry came up elsewhere, but some of the older versions are missing.");
    const pushed = await vm.exec("docker tag registry:2 127.0.0.1:5000/still-up-test:1 && docker push -q 127.0.0.1:5000/still-up-test:1", { on: 3 }); if (pushed.code) wrong.push("Machine 1 went out of service. The registry came up elsewhere, but it takes no new images.");
  } finally { await vm.mustExec("docker node update --availability active tinydock-1"); }
  const back = await vm.exec(`for i in $(seq 90); do [ "$(docker ps -q --filter label=com.docker.swarm.service.name=shop_site --filter status=running)" ] && curl -sf -m 5 -o /dev/null http://127.0.0.1:8080/ && curl -sf -m 5 -o /dev/null ${V2}/ && exit 0; sleep 2; done; exit 1`);
  if (back.code) wrong.push("When machine 1 was back in service, its timetable did not start any more, or nobody reached the registry.");
  return wrong;
}

export const goals = [
  {
    id: "seen", title: "Release day",
    message: `Friday, 16:10. The bus company of the valley. Three computers show the timetable at the three stations.

TORA: I have made a release! Version 2. "release.sh 2", as always. And then...

YOU: Then?

TORA: Then all three stations were dark. Now one is back. Or two. It depends on whom you ask. Docker says: "update completed".

YOU: And which version is it?

TORA: The latest! It says so everywhere: "latest".`,
    expressions: { "TORA: I have made": "proud", "TORA: Then all": "shocked", "TORA: The latest": "frustrated" },
    goal: `There are three machines this time, which are one Docker swarm. Your folder is in all of them. Open the first one with  npx still-up shell , and the others with  npx still-up shell 2  and  npx still-up shell 3. The swarm takes orders on machine 1: docker service ls, docker service ps shop_site, docker service logs registry_line.

Each station asks its own machine: curl http://127.0.0.1:8080. Our registry has all images, and everybody reaches it as 127.0.0.1:5000, through a line of the telephone company (line/, please leave it as it is).

What do the passengers get at each machine? And who turned the machines away when they wanted to fetch version 2? Write it into the file machines.txt. The one who turned them away is one of site, registry, line or docker. For example:
  machine 1: version 7
  machine 2: nothing
  machine 3: version 7
  turned away by docker`,
    hints: [
      "Ask each machine itself:  curl http://127.0.0.1:8080  in each of the three shells. From your own computer, you only see one of them.",
      "docker service ps shop_site --no-trunc  on machine 1 shows what the swarm has tried on each machine, and how it ended.",
      "The program between the machines and the registry writes down what it does:  docker service logs registry_line",
    ],
    async check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "machines.txt"), "utf8"); } catch { /* not there */ }
      const wrong = seen(text);
      return wrong.length ? { wrong } : { right: "One new, one old, one dark. All three are \"latest\", and the update is \"completed\". Every word of it is true, and none of it helps." };
    },
  },
  {
    id: "same", title: "Before the bus at five",
    message: `TORA: At five, the pupils go home. If the station in the village is dark then, their parents will call. All of them.

YOU: The line is free again now. What was it at four?

TORA: The backup. It always runs at four.`,
    expressions: { "TORA: At five": "worried" },
    goal: `Bring version 2 to all three machines now. The passengers may notice it this one time.

And look at why machine 2 still had version 1, and machine 3 had nothing: both had asked for the same name, at the same moment, from the same registry. You will need that for the next task.`,
    hints: [
      "What does each machine have under the name  latest?  docker images --digests  in each of them. The same name can be another image on each.",
      "The swarm has given up on machine 3 after three attempts. Tell it to try again:  docker service update --force ...  or simply make the release once more, now that the line is free.",
      "If a machine cannot fetch an image, but has any image with that name, it starts that one, and says nothing. This is what machine 2 did. Machine 3 had none.",
    ],
    async check({ vm }) {
      let now; for (let i = 0; i < 10; i++) { now = await versions(vm); if (same(now, 2)) return { right: "Three stations, one timetable. The pupils come home, and nobody calls." }; await sleep(2000); }
      return { wrong: [`The passengers get: ${tell(now)}. It should be version 2 everywhere.`] };
    },
  },
  {
    id: "good", title: "Nobody noticed",
    message: `TORA: From now on, I make releases only at night.

YOU: Then you would be alone with it at night.

TORA: Hm. How do the others do it?

YOU: So that nobody notices. Then you can do it on Friday at four.

TORA: You are joking.

YOU: On any Friday but this one.`,
    expressions: { "TORA: Hm.": "worried", "TORA: You are joking": "shocked", "TORA: From now": "frustrated" },
    goal: `Make releases safe. You may change release.sh, stack.yml and app/Dockerfile as you like. We will run  sh release.sh N  on machine 1, twice, while passengers ask all three machines all the time.

- No passenger gets an error, at no machine.
- When release.sh has ended with the exit code 0, all machines have the new version.
- The line is slow. When only the number of the version has changed, a release sends less than 2 MB through it. The timetable alone, data.bin, has 8.

The service is still called shop_site, and everybody asks port 8080. N is a number that we choose, and it is in the file app/version, as before.`,
    hints: [
      "Three separate things. In stack.yml: parallelism: 0 means all machines at the same moment, and Docker stops the old one before it starts the new one. In app/Dockerfile: one COPY for all is one layer for all. In release.sh: --detach does not wait for anybody.",
      "With mode: host, the old and the new one cannot both have port 8080. Without it (published: 8080, target: 80), the port belongs to all machines together, and each passes a passenger on to one that is well. Then  order: start-first  is possible, with  parallelism: 1.",
      "When is the new one well? Docker only knows with a HEALTHCHECK in the Dockerfile. The program reads all of its data before it answers, so \"it runs\" is too early.",
      "Never use a name twice: tag with the version and the time, push, and give the service the digest:  docker image inspect -f '{{index .RepoDigests 0}}' NAME  That can only ever mean this one image. And docker service update --detach=false waits until it is done.",
      "In the Dockerfile:  COPY data.bin /app/  first, and  COPY site.mjs version /app/  after it. The first layer stays the same, and nobody has to fetch it again.",
    ],
    async check({ vm }) {
      const wrong = await good(vm);
      return wrong.length ? { wrong } : { right: "Two releases, on a Friday afternoon, with passengers at every station. Nobody has noticed anything." };
    },
  },
  {
    id: "bad", title: "And if it is broken?",
    message: `TORA: It works! I have made four releases, just for fun.

YOU: And if one of them had been broken?

TORA: Then... it would be broken everywhere, one machine after the other. Very politely.`,
    expressions: { "TORA: It works": "happy" },
    goal: `A release that goes wrong must harm nobody. release.sh ends with an exit code that is not 0, all machines have the old version, and no passenger has seen an error. We try two:

- a new version that starts, but answers every passenger only with an error
- a good version, while the line is full: every download through it is turned away. The registry still takes new images, but no machine can fetch one.`,
    hints: [
      "Docker can go back by itself:  update_config: { failure_action: rollback, monitor: 5s }  But it must notice first. What does your HEALTHCHECK say about a page that answers with 500?",
      "How did it end? docker service inspect -f '{{.UpdateStatus.State}}' shop_site  says completed, rollback_completed or paused. The exit code of release.sh should follow from that, and not from the last command by chance.",
      "With the line full, the image is on machine 1 only. So first bring it to all machines, and touch the site only when each of them has it. If that does not work, end there. A global service that only sleeps, or a job of the mode global-job, makes every machine fetch an image.",
      "docker service create --name ahead --mode global-job --restart-condition none --detach=false IMAGE true  runs once on each machine. Give it an end with timeout, count with  docker service ps ahead  how many are Complete, try it again a few times, and remove it.",
    ],
    async check({ vm }) {
      const wrong = await bad(vm);
      return wrong.length ? { wrong } : { right: "One was broken, one never arrived, and at the stations hung the old timetable, as if nothing had happened. Nothing has." };
    },
  },
  {
    id: "lost", title: "The egg and the hen",
    message: `TORA: The electrician comes on Monday. Machine 1 must be off for an hour. That is all right, isn't it? We have three.

YOU: The registry is on machine 1. And only there.

TORA: Then another machine starts it. That is what a swarm is for!

YOU: And from where does it get the image of the registry?

TORA: From the regist... Oh.`,
    expressions: { "TORA: Then another": "proud", "TORA: From the regist": "worried", "TORA: The electrician": "worried" },
    goal: `When machine 1 is out of service, the registry must come up on another machine by itself, with all the versions that it had, and must take new ones. Change registry.yml for that, and bring it out. There is no internet that could help: in April, nobody at the bus company has paid it.

We take machine 1 out of service with  docker node update --availability drain tinydock-1 , look, and bring it back. The two services are still called registry_registry and registry_line, and everybody reaches them as 127.0.0.1:5000. There is only one line: the telephone company has not built a second one.`,
    hints: [
      "What binds the registry to machine 1? A rule in registry.yml, its image, and its data. All three have to go.",
      "The image: which machine has which one already? docker images  in each of them. An image that is there needs no registry. One that is missing can be fetched today, while all is well, by hand on each machine.",
      "The data: a volume is only on one machine. But your folder, /mnt/host, is the same one in all three. Copy the old data before you switch:  docker run --rm -v registry_data:/from -v /mnt/host/registry-data:/to --entrypoint sh registry:2 -c 'cp -a /from/. /to/'",
      "In registry.yml: image: registry:2, volumes: [\"/mnt/host/registry-data:/var/lib/registry\"], no constraints. On machines 2 and 3 once:  docker pull 127.0.0.1:5000/line:latest  Then on machine 1:  docker stack deploy --resolve-image never -c registry.yml registry",
    ],
    async check({ vm }) {
      const wrong = await lost(vm);
      return wrong.length ? { wrong } : { right: "Machine 1 went, and the registry moved house, with all of its furniture. The electrician can come." };
    },
  },
];

export const end = `Monday, 14:00. The electrician is drinking coffee.

ELECTRICIAN: Which one shall I switch off?

TORA: Whichever you like.

What happened: the release told three machines at the same moment to throw away what they had, and then to fetch the new one, through a line that was full. Machine 1 had built the new version itself. Machine 2 could not get it, but had an old image with the same name, and started that without a word. Machine 3 had none. And Docker called it completed, because it had been told that failures do not matter.

To take with you: a name like "latest" says what somebody meant, on that machine, at that time. Only the digest says what it is. Bring everything to where it is needed before you touch what runs. Replace one after the other, let the new one show that it is well, and only then let the old one go. A release needs two ends, "everywhere" and "nowhere", and must say which one it was. And look for the circles: what starts the thing that starts everything else?`;
