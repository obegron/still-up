// SPOILERS. The story, the hints and the checks of level k8s. Play it first.
const BOTH = [1, 2], sleep = ms => new Promise(done => setTimeout(done, ms)), URL = "http://127.0.0.1:30080";
const each = (vm, command, options) => Promise.all(BOTH.map(on => vm.exec(command, { ...options, on })));

// Both machines get the images now, and not when a pod wants to move
export const prepare = vm => vm.podImages(["node:24-alpine", "redis:7-alpine"]);

// Visitors, four at a time: what does each of them get?
async function ask(vm, times, { on = 1, limit = 40, path = "/" } = {}) {
  const { out } = await vm.exec(`d=$(mktemp -d); for i in $(seq ${times}); do curl -s -m ${limit} -w '\\n#### %{http_code} %{exitcode}\\n' '${URL}${path}' >$d/$i & [ $((i % 4)) = 0 ] && wait; done; wait; for i in $(seq ${times}); do cat $d/$i; done; rm -r $d`, { on });
  return out.split(/\n#### /).slice(1).map((end, i, all) => {
    const [code, exit] = end.split("\n")[0].split(" "), text = i ? all[i - 1].split("\n").slice(1).join("\n") : out.split("\n#### ")[0];
    let body; try { body = JSON.parse(text); } catch { /* not the website */ }
    return { code, body, what: exit === "28" ? `no answer for ${limit} seconds` : code === "000" ? "turned away" : code !== "200" ? "an error" : path === "/" && !body?.tonight ? "something else than the films" : "" };
  });
}
const tell = list => { const bad = list.filter(r => r.what), kinds = [...new Set(bad.map(r => r.what))]; return kinds.map(kind => `${bad.filter(r => r.what === kind).length} of ${list.length} visitors got: ${kind}.`); };
const settled = (vm, seconds = 200) => vm.exec(`end=$(( $(date +%s) + ${seconds} )); for d in site redis; do kubectl rollout status deployment/$d --timeout=${seconds}s >/dev/null 2>&1; done
  while [ $(date +%s) -lt $end ]; do kubectl get pods --no-headers 2>/dev/null | grep -E '^(site|redis)-' | grep -vqE ' ([1-9])/\\1 +Running ' || exit 0; sleep 5; done; exit 1`);
// Until the pods, which have perhaps just started, have read their films. All of them: twelve visitors hardly miss one
async function open(vm, seconds = 120) {
  await settled(vm); const end = Date.now() + seconds * 1e3; let list;
  do list = await ask(vm, 12); while (list.some(r => r.what === "turned away") && Date.now() < end && !await sleep(2000));
  return list;
}
const version = async vm => Math.max(0, ...(await ask(vm, 6)).map(r => Number(r.body?.version) || 0));

export const ready = async vm => {
  await settled(vm);
  for (let i = 0; i < 40; i++) { if ((await ask(vm, 6)).filter(r => !r.what).length >= 3) return true; await sleep(2000); }
  return false;
};
// The release of this afternoon, until nobody gets an answer any more
export async function after(vm) {
  await vm.mustExec("timeout 300 sh release.sh 2");
  for (let i = 0; i < 40; i++) {
    const list = await ask(vm, 5, { limit: 4 });
    if (list.every(r => r.what) && list.filter(r => /no answer/.test(r.what)).length >= 2) return;
    await sleep(1500);
  }
  throw new Error("The release did not go wrong as it should.");
}

// Many visitors at the same time, each with a language
const BURST = `const http = require("node:http"), [, n, language, most = 8] = process.argv, got = {}; let left = Number(n), open = 0;
const go = () => { while (left && open < most) { left--; open++; const end = what => { open--; got[what] = (got[what] ?? 0) + 1; if (!left && !open) console.log(JSON.stringify(got)); else if (what === "turned away") setTimeout(go, 200); else go(); };
  const r = http.get({ host: "127.0.0.1", port: 30080, agent: false, timeout: 40000, headers: language ? { "accept-language": language + ",en;q=0.5" } : {} }, a => a.resume().on("end", () => end(a.statusCode === 200 ? "good" : "an error")).on("error", () => end("half an answer")));
  r.on("timeout", () => r.destroy(Object.assign(new Error(), { late: true }))).on("error", e => end(e.late ? "no answer for 40 seconds" : e.code === "ECONNREFUSED" ? "turned away" : "a connection that broke off")); } }; go();`;
const burst = async (vm, n, language = "") => JSON.parse((await vm.mustExec(`docker run --rm --init --network host node:24-alpine node -e '${BURST}' ${n} ${language}`)).trim().split("\n").at(-1));
const unhappy = (got, n, who) => Object.entries(got).filter(([what]) => what !== "good").map(([what, k]) => `${k} of ${n} ${who} got: ${what}.`);

// Visitors at both machines, who count what goes wrong. More who want the films would be too many for a good program on a slow
// computer. So the others only knock: that costs nothing, and shows as well whether somebody is there
const CROWD = `const http = require("node:http"), net = require("node:net"), at = { host: "127.0.0.1", port: 30080 }, bad = []; let all = 0;
const came = () => { const at = Date.now(); return what => { all++; if (what) bad.push({ what, at }); }; }, failed = (end, e) => end(e.late ? "no answer for 60 seconds" : e.code === "ECONNREFUSED" ? "turned away" : "a connection that broke off"), late = () => Object.assign(new Error(), { late: true });
const ask = () => { const end = came(), r = http.get({ ...at, agent: false, timeout: 60000, headers: all % 3 ? { "accept-language": "nb-NO,nb;q=0.9" } : {} }, a => a.resume().on("end", () => end(a.statusCode === 200 ? "" : "an error")).on("error", () => end("half an answer"))); r.on("timeout", () => r.destroy(late())).on("error", e => failed(end, e)); };
const knock = () => { const end = came(), s = net.connect({ ...at, timeout: 60000 }, () => { end(""); s.on("error", () => {}).destroy(); }); s.on("timeout", () => s.destroy(late())).on("error", e => failed(end, e)); };
setInterval(ask, 2000); if (process.argv[1]) setInterval(knock, 250); process.on("SIGTERM", () => { console.log(JSON.stringify({ all, bad })); process.exit(); });`;
async function visitors(vm, knock, work) {
  const start = await each(vm, `docker rm -f still-up-crowd >/dev/null 2>&1; docker run -d --init --name still-up-crowd --network host node:24-alpine node -e '${CROWD}' ${knock}`);
  if (start.some(({ code }) => code)) throw new Error(`The visitors could not come: ${start.map(r => r.err).join()}`);
  let result, counts; try { await sleep(3000); result = await work(); await sleep(3000); } finally { counts = await each(vm, "docker stop -t 5 still-up-crowd >/dev/null; docker logs still-up-crowd; docker rm -f still-up-crowd >/dev/null"); }
  const all = counts.map(({ out }) => JSON.parse(out.trim().split("\n").at(-1))), total = all.reduce((sum, one) => sum + one.all, 0);
  // The times at which the pods of the website were told to go
  const { out } = await vm.exec("kubectl get events --field-selector reason=Killing -o custom-columns=P:.involvedObject.name,T:.lastTimestamp --no-headers"), told = out.split("\n").map(line => line.trim().split(/\s+/)).filter(([pod]) => pod.startsWith("site-")).map(([, time]) => Date.parse(time));
  const bad = theirs(all.flatMap(one => one.bad), told), kinds = [...new Set(bad.map(one => one.what))];
  return { ...result, lost: bad.length, unhappy: kinds.map(what => `${bad.filter(one => one.what === what).length} of ${total} visitors got: ${what}.`) };
}
// The lost visitors for whom the player can do something. A pod that leaves must stay until all machines know that it is leaving.
// A busy computer can need half a minute for that, and then also somebody who waits long enough loses a few, late. Whoever does
// not wait loses them at once, in the first seconds
export function theirs(lost, told) {
  return lost.filter(({ what, at }) => {
    const since = (at - Math.max(...told.filter(time => time <= at))) / 1000;
    return !(/turned away|broke off/.test(what) && since >= 6 && since < 120);
  });
}

// On a computer that is very busy, one visitor can get lost for which the player can do nothing. Whoever has made only half of
// the repair loses some each time, so with a few dozen lost ones, a second try decides
const FEW = 60;
async function fair(attempt) {
  const { wrong, lost, other } = await attempt();
  return lost && lost <= FEW && !other ? (await attempt()).wrong : wrong;
}

async function second(vm) {
  const now = await open(vm); let wrong = tell(now); if (wrong.length) return wrong;
  const languages = async () => (await ask(vm, 1, { path: "/languages" }))[0], before = await languages();
  if (before.what === "turned away") return ["Somebody wanted to see /languages, and was turned away."];
  if (before.what || !before.body) return ["The website does not say which languages its visitors speak, at /languages. That is what is new in version 2."];
  const none = await burst(vm, 12), many = await burst(vm, 60, "fo-FO"); wrong = [...unhappy(none, 12, "visitors who do not say what they speak"), ...unhappy(many, 60, "visitors from the Faroe Islands")]; if (wrong.length) return wrong;
  // A program may answer first and count then, and on a slow computer that takes a while. As long as there are more each time, we wait
  let count = 0; for (let same = 0, now; count < 60 && same < 5; await sleep(2000)) { now = ((await languages()).body?.["fo-FO"] ?? 0) - (before.body["fo-FO"] ?? 0); same = now === count ? same + 1 : 0; count = now; }
  if (count !== 60) return [`60 visitors from the Faroe Islands (fo-FO) have come, all at once. At /languages, there are ${count} more than before.`];
  // All pods die in the middle of their work. So there is a rush until they do, and not only once: they must not be lucky
  for (let i = 0; i < 3; i++) {
    await vm.mustExec(`docker rm -f still-up-rush >/dev/null 2>&1; docker run -d --init --name still-up-rush --network host node:24-alpine node -e '${BURST}' 1000000 is-IS 40 >/dev/null`);
    try { await sleep(3000); await vm.exec("kubectl delete $(kubectl get pods -o name | grep '^pod/site-') --force --grace-period=0 >/dev/null 2>&1"); await sleep(1500); } finally { await vm.exec("docker rm -f still-up-rush >/dev/null"); }
    await sleep(3000); wrong = tell(await open(vm, 180)); if (wrong.length) return wrong.map(text => `In the middle of the evening, all pods of the website were killed. New ones came. Then: ${text}`);
  }
  return [];
}
// The pods of the website that have not been told to go
const staying = async vm => (await vm.mustExec("kubectl get pods -o custom-columns=P:.metadata.name,D:.metadata.deletionTimestamp --no-headers | awk '/^site-/ && $2 == \"<none>\" { print $1 }' | sort")).trim();
// Does everybody get version n? A pod that has been told to go still answers while it says goodbye, and then a visitor may get
// the old version for a moment after a good release. But if more pods went after the end of release.sh, it ended too early
async function everybody(vm, n) {
  const then = await staying(vm), end = Date.now() + 120e3; let old;
  while ((old = (await ask(vm, 8)).some(r => r.body && r.body.version !== String(n))) && Date.now() < end) await sleep(3000);
  return !old && await staying(vm) === then;
}
async function release(vm) {
  const wrong = tell(await open(vm)); if (wrong.length) return wrong;
  return fair(async () => {
    const wrong = [], n = 1 + Math.max(2, await version(vm)), run = await visitors(vm, "knock", async () => {
      const { code, out, err } = await vm.exec(`timeout 420 sh release.sh ${n} </dev/null`), all = code !== 0 || await everybody(vm, n); await settled(vm, 100);
      return { code, said: (out.trim() || err.trim()).split("\n").at(-1).slice(0, 140), all };
    });
    if (run.code) wrong.push(`We made a release, version ${n}. release.sh ended with the exit code ${run.code}. Its last line was: "${run.said}"`);
    else if (!run.all) wrong.push(`We made a release, version ${n}. When release.sh had ended, visitors still got another version.`);
    return { wrong: [...wrong, ...run.unhappy.map(text => `During the release, ${text}`)], lost: run.lost, other: wrong.length };
  });
}
// Takes a machine out. It may take its time, as long as something leaves it: only three minutes without that are "never"
async function empty(vm, node) {
  const left = async () => Number((await vm.exec(`kubectl get pods --field-selector spec.nodeName=${node} --no-headers 2>/dev/null | grep -c .`)).out);
  for (let before = Infinity, now; (now = await left()) < before;) {
    before = now; if ((await vm.exec(`kubectl drain ${node} --ignore-daemonsets --delete-emptydir-data --timeout=180s`)).code === 0) return true;
  }
  return false;
}
async function drain(vm) {
  let wrong = tell(await open(vm)); if (wrong.length) return wrong;
  const first = (await vm.mustExec("kubectl get pods -o custom-columns=P:.metadata.name,N:.spec.nodeName --no-headers | awk '/^redis-/ { print $2; exit }'")).trim() || "vm2";
  // Both in turn, also in a second try: a machine that has just been emptied has nothing more to lose
  wrong = await fair(async () => {
    let lost = 0; const wrong = [];
    for (const node of [first, first === "vm1" ? "vm2" : "vm1"]) {
      try {
        const run = await visitors(vm, "", async () => { const done = await empty(vm, node); await settled(vm); return { done }; });
        lost += run.lost; wrong.push(...run.unhappy.map(text => `While ${node} was taken out, ${text}`));
        if (!run.done) return { wrong: [`We wanted to take ${node} out (kubectl drain ${node}). It never ended: for three minutes, nothing more has left.`, ...wrong], other: true };
      } finally { await vm.exec(`kubectl uncordon ${node}`); await settled(vm); }
      if (lost > FEW) break;
    }
    return { wrong, lost };
  });
  if (wrong.length) return wrong;
  return tell(await open(vm));
}

export const goals = [
  {
    id: "back", title: "The doors open at seven",
    message: `Friday, 16:40. The cinema by the harbour. Two machines, one Kubernetes, one neon sign.

MIRA: The website is dead. Since half past four.

YOU: What was at half past four?

MIRA: I have released version 2. Then it worked. For a moment. I have started all the pods again, twice!

YOU: And what does Kubernetes say?

MIRA: That everything is well. Running, Ready, green everywhere. I have never seen so much green. And the doors open at seven!`,
    expressions: { "MIRA: The website": "worried", "MIRA: I have released": "frustrated", "MIRA: That everything": "frustrated" },
    goal: `There are two machines, vm1 and vm2. Your folder is in both. Open the first with  npx still-up shell , where kubectl works, and the second with  npx still-up shell 2.  What runs is in cinema.yaml, and the programs are in site/.

Visitors ask  curl -m 10 http://127.0.0.1:30080  in both machines, and most of them wait for ever. Make the website answer again before the doors open. You do not have to know why yet.

"Now and then, somebody is turned away. That was always so," says Mira. That comes next.`,
    hints: [
      "What was the last change, and how do you take it back? First bring back what worked, and then look for the cause.",
      "kubectl rollout history deployment/site  shows what there was, and  kubectl rollout undo deployment/site  goes back one step. A pod of the website needs a quarter of a minute before it opens its doors.",
      "sh release.sh 1  does the same: version 1 did not have this fault.",
    ],
    async check({ vm }) {
      await settled(vm); let list = await ask(vm, 8);
      for (let i = 0; i < 15 && list.every(r => r.what === "turned away"); i++) { await sleep(2000); list = await ask(vm, 8); }   // they still read their films
      const waiting = list.filter(r => /no answer/.test(r.what)).length;
      if (waiting) return { wrong: [`${waiting} of ${list.length} visitors waited for 20 seconds and got no answer.`] };
      if (!list.some(r => !r.what)) return { wrong: tell(list) };
      return { right: "The films are back, two hours before they begin. Mira breathes again. Version 2 can wait until you know what it did." };
    },
  },
  {
    id: "refused", title: "Now and then",
    message: `YOU: One visitor of three is turned away. That is not "now and then".

MIRA: They come again and then it works. I thought that it is the internet.

YOU: What kind of internet?

MIRA: The kind that is by the sea.`,
    goal: `Nobody may be turned away. Two pods of the website run, and both are well: each one, asked by itself, always answers.

We ask 40 times, at both machines.`,
    hints: [
      "Whom does the service ask?  kubectl get endpointslices  shows the addresses, and  kubectl get pods -o wide  whose they are. Count them.",
      "A service does not know deployments. It only knows labels: it asks each pod that has the ones in its  selector.  kubectl get pods --show-labels",
      "In cinema.yaml, the service site needs one more word in its selector, so that it only means the pods of the website:  { app: cinema, part: site }  Then  sh system.sh.",
    ],
    async check({ vm }) {
      const start = await open(vm), list = [...start.some(r => /no answer/.test(r.what)) ? start : (await Promise.all(BOTH.map(on => ask(vm, 20, { on })))).flat()], wrong = tell(list);
      return wrong.length ? { wrong } : { right: "Forty visitors, forty answers. The neon sign is only a neon sign again." };
    },
  },
  {
    id: "second", title: "Version 2, again",
    message: `MIRA: And now version 2, please. The mayor wants to know which languages our visitors speak.

YOU: It stopped everything, Mira.

MIRA: But why? One pod asks after the other, so that nobody is forgotten. I was so proud of that.

YOU: What do the others do while one of them asks?

MIRA: They wait their turn.

YOU: And if it never comes?`,
    expressions: { "MIRA: But why": "worried" },
    goal: `Bring out version 2 so that it keeps running. You may change site/site.mjs and cinema.yaml. It must still count the languages, and show them at /languages.

- Visitors come many at a time, and each one is counted, exactly once.
- Not everybody says which language they speak. curl does not, for example. They want to see the films, too.
- We kill all pods in the middle of their work. The new ones must be able to go on.

A pod takes a changed program only when it starts:  kubectl rollout restart deployment/site.`,
    hints: [
      "Bring version 2 out again and ask once with curl. Then look at once:  kubectl logs deployment/site --all-pods  Which line has failed, and which line did it never reach?",
      "What is left behind is not in the pods, so starting them again does not help:  kubectl exec deployment/redis -- redis-cli GET languages:lock  and  TTL languages:lock  (-1 means for ever).",
      "A lock in another program needs an end: finally { } gives it back after an error, but not when the pod dies. An expiry gives it back in both cases. And whoever waits should not ask more often than now: many who ask all the time stop each other.",
      "Does it need a lock at all? HINCRBY adds one, and Redis does one command after the other. Without the lock, nobody is forgotten either. And a visitor without accept-language can be \"unknown\".",
    ],
    async check({ vm }) {
      const wrong = await second(vm);
      return wrong.length ? { wrong } : { right: "Sixty people from the Faroe Islands, all counted, and nobody had to wait for a pod that was already dead." };
    },
  },
  {
    id: "release", title: "Between two films",
    message: `MIRA: There is a mistake in a film title. I'll make a quick release.

YOU: Now? How long is the website away then?

MIRA: Not at all! "Successfully rolled out", it says so. There are two pods, and it takes one after the other.

YOU: And your telephone, does it ring then?

MIRA: ... Is that why?`,
    expressions: { "MIRA: Not at all": "frustrated", "MIRA: ... Is": "worried", "MIRA: There is a mistake": "worried" },
    goal: `We run  sh release.sh N  while visitors come to both machines all the time. Nobody may get an error or be turned away, and when release.sh has ended with the exit code 0, everybody gets the new version.

You may change cinema.yaml, site/site.mjs and release.sh. The distributor of the films stays slow: a pod needs its quarter of a minute.`,
    hints: [
      "When does Kubernetes believe that a new pod is ready? Without a  readinessProbe : as soon as the program runs. What does the program do in its first 15 seconds?",
      "The probe can ask for a page:  readinessProbe: { httpGet: { path: /ready, port: 8000 }, periodSeconds: 3, timeoutSeconds: 10 }  With one of its own, a probe is not counted as a visitor.",
      "And the old pod? On SIGTERM, it goes at once, with visitors at the counter. Let it finish what it has begun:  server.close(() => process.exit())",
      "It takes some seconds until both machines know that a pod is leaving, and until then they send visitors to it. So it should wait before it closes:  lifecycle: { preStop: { sleep: { seconds: 15 } } }",
      "And in the deployment:  strategy: { rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } }  First the new one, then the old one may go.",
    ],
    async check({ vm }) {
      const wrong = await release(vm);
      return wrong.length ? { wrong } : { right: "A release at the best time of the evening. Mira's telephone has not rung. She has checked twice that it is on." };
    },
  },
  {
    id: "drain", title: "The new fan",
    message: `Saturday, 11:00.

OLE: The fan of vm2 sounds like the third act of a war film. I have a new one here. Can I switch it off?

MIRA: Kubernetes has a command for that. It takes everything away from a machine first. I tried it once.

OLE: And?

MIRA: It has never ended.`,
    expressions: { "MIRA: It has never": "frustrated", "OLE: And?": "worried" },
    goal: `We take first one machine out and then the other, with  kubectl drain NODE --ignore-daemonsets --delete-emptydir-data , and bring each one back with  kubectl uncordon.  Meanwhile, visitors come all the time.

- Each drain ends. It may take some minutes, as long as it goes on.
- Nobody gets an error or is turned away.

There is only one Redis, and it has no disk. When it moves, the numbers may begin again at zero. The visitors want to see the films even while it is away. The machines are slow when everything starts at the same time.`,
    hints: [
      "Try it:  kubectl drain vm2 --ignore-daemonsets --delete-emptydir-data --timeout=30s  Who does not want to go, and why? Do not forget  kubectl uncordon vm2.",
      "kubectl get pdb  \"At least one Redis\" sounds good. How many are there, and how many may go then?",
      "What does count() do while Redis is moving? The number of visitors is nice to have, and the films are why they come. Give redis() a time limit, and answer without the number (null). Not too short a limit: to look up the name redis can take three seconds when a machine is busy.",
      "drain takes everything that may go at once. If both pods of the website are on the same machine, both go. A PodDisruptionBudget with  maxUnavailable: 1  for the pods of the website makes it take one after the other.",
      "One budget can be for all pods together, so that the machine never has to start more than one thing at a time:  maxUnavailable: 1  with  selector: { matchExpressions: [{ key: app, operator: In, values: [cinema, redis] }] }",
    ],
    async check({ vm }) {
      const wrong = await drain(vm);
      return wrong.length ? { wrong } : { right: "vm2 went, then vm1 went, and in the cinema by the harbour nobody looked up from the popcorn." };
    },
  },
];

export const end = `Saturday, 21:15. "Nobody Calls on Sunday" is sold out.

MIRA: It is still all green.

YOU: Yes. But now it means something.

What happened: version 2 took a lock, asked for the visitor's language, and gave the lock back. The neon sign has no language. The program failed in the middle, the lock stayed in Redis, and from then on every pod waited for one that would never come. New pods waited as well, as the lock was not in the pods. And the sign had the same label as the website, so that the service sent it every third visitor. It never let one of them in.

To take with you: "Running" says that a program has started, and "Ready" says what you have told it to say. Nothing more. First take back the last change, and then look for the cause. A lock needs an end, even when its owner has none. Whoever leaves should first stop letting people in, then serve those who are inside, and then go. And a rule that protects something must also allow it to move.`;
export const endExpressions = { "MIRA: It is still": "proud" };
