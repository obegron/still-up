// SPOILERS for level k8s
import fs from "node:fs";
import { failed } from "./player.mjs";

const good = name => fs.readFileSync(new URL(`../levels/k8s/spoilers/good/${name}`, import.meta.url), "utf8");
const begin = async p => { await p.expect("start", ["start", "k8s", "--dir", p.dir], 0, /1 of 5: The doors open at seven/); await p.sh("kubectl rollout undo deployment/site"); await p.expect("back", ["check"], 0, /The films are back.*2 of 5/); };
const out = p => p.sh("sh system.sh; kubectl rollout restart deployment/site; kubectl rollout status deployment/site --timeout=300s");
const SELECTOR = ["  selector: { app: cinema }\n", "  selector: { app: cinema, part: site }\n"], V2 = ['VERSION, value: "1"', 'VERSION, value: "2"'];
const LOCK = /    \/\/ New: which languages[^]*?languages:lock"\);\n/;
const MOUNT = "          volumeMounts: [{ name: site, mountPath: /site, readOnly: true }]\n      volumes: [{ name: site, hostPath: { path: /mnt/host/site } }]\n---\napiVersion: apps/v1\nkind: Deployment\nmetadata: { name: board }";
const inSite = more => [MOUNT, more + MOUNT];

export async function right(p) {
  await p.expect("start", ["start", "k8s", "--dir", p.dir], 0, /1 of 5: The doors open at seven/);
  await p.expect("nothing done", ["check"], 1, /visitors waited for 20 seconds and got no answer/);
  await p.sh("kubectl rollout restart deployment/site; kubectl rollout status deployment/site --timeout=300s; sleep 25"); await p.expect("only started again", ["check"], 1, /got no answer/);
  await p.sh("kubectl rollout undo deployment/site --to-revision=1"); await p.expect("back", ["check"], 0, /The films are back.*2 of 5/);
  await p.expect("still turned away", ["check"], 1, /visitors got: turned away/);
  p.edit("cinema.yaml", SELECTOR); await p.sh("sh system.sh"); await p.expect("refused", ["check"], 0, /forty answers.*3 of 5/);
  await p.expect("still version 1", ["check"], 1, /does not say which languages/);
  p.write("site/site.mjs", good("site.mjs")); p.edit("cinema.yaml", V2); await out(p); await p.expect("second", ["check"], 0, /Faroe Islands, all counted.*4 of 5/);
  await p.expect("a gap at the release", ["check"], 1, /During the release, \d+ of \d+ visitors got: turned away/);
  p.write("cinema.yaml", good("cinema.yaml").replace(/# Move one after[^]*/, p.read("cinema.yaml").match(/# Redis is important[^]*/)[0])); await out(p); await p.expect("release", ["check"], 0, /telephone has not rung.*5 of 5/);
  await p.expect("it never ends", ["check"], 1, /It never ended/);
  p.write("cinema.yaml", good("cinema.yaml")); await out(p); await p.expect("drain", ["check"], 0, /Level solved/);
}
// Keeps the lock, with an end. The sign loses its label, the program itself waits before it goes, and Redis has no budget at all
export async function other(p) {
  await begin(p);
  p.edit("cinema.yaml", ["{ app: cinema, part: board }", "{ app: sign, part: board }"]); await p.sh("kubectl delete deployment board; sh system.sh"); await p.expect("refused", ["check"], 0, /3 of 5/);
  p.edit("site/site.mjs", ['while (await redis("SETNX", "languages:lock", os.hostname()) !== 1) await sleep(500);', 'while (await redis("SET", "languages:lock", os.hostname(), "NX", "EX", "10") !== "OK") await sleep(500);'],
    ['req.headers["accept-language"].split(",")[0]', '(req.headers["accept-language"] || "none").split(",")[0]'],
    ["visits: await count(req),", "visits: await Promise.race([count(req).catch(() => null), sleep(12000).then(() => null)]),"],
    ['console.log("goodbye"); process.exit(); }', 'console.log("goodbye"); setTimeout(() => server.close(() => process.exit()), 15000); }']);
  p.edit("cinema.yaml", V2, inSite("          readinessProbe: { tcpSocket: { port: 8000 }, periodSeconds: 3, timeoutSeconds: 10 }\n"),
    ["  replicas: 2\n", "  replicas: 2\n  strategy: { rollingUpdate: { maxUnavailable: 0 } }\n"], ["metadata: { name: redis }\nspec:\n  minAvailable: 1\n  selector: { matchLabels: { app: redis } }", "metadata: { name: site }\nspec:\n  minAvailable: 1\n  selector: { matchLabels: { part: site } }"]);
  await p.sh("kubectl delete pdb redis; kubectl exec deployment/redis -- redis-cli DEL languages:lock"); await out(p);
  await p.expect("second", ["check"], 0, /4 of 5/);
  await p.expect("release", ["check"], 0, /5 of 5/); await p.expect("drain", ["check"], 0, /Level solved/);
  // Kubernetes ends, as when the computer is too busy. It must come back by itself, and that may take minutes
  await p.sh("kill -9 $(docker inspect -f '{{.State.Pid}}' k3s-server)"); let back = ""; const end = Date.now() + 15 * 60e3;
  while (!/Ready.*Ready.*200/s.test(back) && Date.now() < end) { await new Promise(done => setTimeout(done, 5000)); back = (await p.sh("kubectl get nodes --no-headers 2>/dev/null | grep -w Ready; curl -s -m 30 -o /dev/null -w '%{http_code}' http://127.0.0.1:30080/")).out; }
  if (/Ready.*Ready.*200/s.test(back)) console.log("ok   k8s-other: back after its end"); else failed(`k8s-other: Kubernetes did not come back: ${back}`);
}
export async function wrong(p) {   // half repairs
  await begin(p); p.edit("cinema.yaml", SELECTOR); await p.sh("sh system.sh"); await p.expect("refused", ["check"], 0, /3 of 5/);
  const old = p.read("site/site.mjs"); p.edit("cinema.yaml", V2);
  p.edit("site/site.mjs", ['req.headers["accept-language"].split(",")[0]', '(req.headers["accept-language"] ?? "none").split(",")[0]']);
  await p.sh("kubectl exec deployment/redis -- redis-cli DEL languages:lock"); await out(p); await p.expect("the lock of the dead", ["check"], 1, /all pods of the website were killed.*no answer/);
  p.write("site/site.mjs", old.replace(LOCK, '    const l = (req.headers["accept-language"] ?? "none").split(",")[0]; const n = Number(await redis("HGET", "languages", l)) || 0; await sleep(20); await redis("HSET", "languages", l, n + 1);\n'));
  await out(p); await p.expect("some are forgotten", ["check"], 1, /there are \d+ more than before/);
  p.write("site/site.mjs", good("site.mjs")); await out(p); await p.expect("second", ["check"], 0, /4 of 5/);
  p.write("cinema.yaml", good("cinema.yaml").replace(/ {10}lifecycle.*\n/, "")); await out(p); await p.expect("leaves too early", ["check"], 1, /During the release, \d+ of \d+ visitors got/);
  p.write("cinema.yaml", good("cinema.yaml").replace(/# Move one after[^]*/, "")); await p.sh("kubectl delete pdb redis"); await out(p);
  const waits = p.read("release.sh"); p.edit("release.sh", ["kubectl rollout status deployment/site\n", ""]); await p.expect("does not wait", ["check"], 1, /When release.sh had ended, visitors still got another version/);
  p.write("release.sh", waits); await p.expect("release", ["check"], 0, /5 of 5/);
  p.write("site/site.mjs", good("site.mjs").replace(".catch(error => { console.log(error.message); return null; })", "")); await out(p);
  await p.expect("the numbers more important than the films", ["check"], 1, /While vm\d was taken out, .* got: (an error|turned away)/);
}
