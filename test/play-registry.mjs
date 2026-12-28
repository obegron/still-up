// SPOILERS for level registry
import fs from "node:fs";

const good = name => fs.readFileSync(new URL(`../levels/registry/spoilers/good/${name}`, import.meta.url), "utf8");
const SEEN = "machine 1: version 2\nmachine 2: version 1\nmachine 3: nothing\nturned away by line\n";
const begin = async p => { await p.expect("start", ["start", "registry", "--dir", p.dir], 0, /1 of 5: Release day/); p.write("machines.txt", SEEN); await p.expect("seen", ["check"], 0, /One new, one old, one dark.*2 of 5/); };
const again = async p => { await p.sh("sh release.sh 2; sleep 5"); await p.expect("once more", ["check"], 0, /Three stations, one timetable.*3 of 5/); };
const FAST = p => p.edit("app/Dockerfile", ["COPY . /app\n", "COPY data.bin /app/\nCOPY site.mjs version /app/\nHEALTHCHECK --interval=2s --timeout=10s --start-period=20s CMD wget -qO /dev/null http://127.0.0.1/\n"]);

export async function right(p) {
  await p.expect("start", ["start", "registry", "--dir", p.dir], 0, /1 of 5: Release day/);
  await p.expect("no file", ["check"], 1, /no file machines\.txt/); await p.expect("no fourth machine", ["shell", "4"], 1, /machines 1 to 3/);
  p.write("machines.txt", SEEN.replace("nothing", "version 1").replace("line", "registry")); await p.expect("half", ["check"], 1, /Machine 3 does not give.*not registry that turned/);
  p.write("machines.txt", SEEN); await p.expect("seen", ["check"], 0, /2 of 5/);
  await p.expect("nothing done", ["check"], 1, /machine 1: version 2, machine 2: version 1, machine 3: nothing/); await again(p);
  await p.expect("the old release", ["check"], 1, /Not yet\. - We made a (second )?release/);
  p.write("app/Dockerfile", good("app/Dockerfile")); p.write("stack.yml", good("stack.yml")); p.write("release.sh", good("release.sh"));
  await p.expect("good", ["check"], 0, /Nobody has noticed anything.*4 of 5/); await p.expect("bad", ["check"], 0, /as if nothing had happened.*5 of 5/);
  await p.expect("still on machine 1", ["check"], 1, /still had no registry/);
  p.write("registry.yml", good("registry.yml")); await p.sh("mkdir -p registry-data; docker run --rm -v registry_data:/from -v /mnt/host/registry-data:/to --entrypoint sh registry:2 -c 'cp -a /from/. /to/'");
  for (const on of [2, 3]) await p.sh("for i in 1 2 3 4 5; do docker pull -q 127.0.0.1:5000/line:latest && break; sleep 2; done", on);
  await p.sh("docker stack deploy --resolve-image never -c registry.yml registry; for i in $(seq 60); do curl -sf -o /dev/null http://127.0.0.1:5000/v2/ && break; sleep 1; done; sleep 5");
  await p.expect("moved", ["check"], 0, /Level solved/);
}
export async function other(p) {   // only what Docker itself can do: update, wait, and go back
  await begin(p); await again(p); FAST(p);
  p.edit("stack.yml", [", mode: host", ""], ["parallelism: 0, failure_action: continue", "parallelism: 1, order: start-first, failure_action: rollback, monitor: 5s"]);
  await p.sh("docker stack deploy --detach=false --resolve-image never -c stack.yml shop");
  p.write("release.sh", `cd "$(dirname "$0")" || exit 1
echo "$1" > app/version; name=127.0.0.1:5000/site:v$1-$(date +%s)
docker build -q -t $name app && docker push -q $name || exit 1
timeout 200 docker service update --quiet --detach=false --image "$(docker image inspect -f '{{index .RepoDigests 0}}' $name)" shop_site
[ "$(docker service inspect -f '{{.UpdateStatus.State}}' shop_site)" = completed ]
`);
  await p.expect("good", ["check"], 0, /4 of 5/); await p.expect("bad", ["check"], 0, /5 of 5/);
}
export async function wrong(p) {   // one after the other, but each has its own port: whoever is there is sent away
  await begin(p); await again(p); FAST(p);
  p.edit("stack.yml", ["parallelism: 0, failure_action: continue", "parallelism: 1"]); p.edit("release.sh", ["--quiet --detach --force", "--quiet --detach=false --force"]);
  await p.sh("docker stack deploy --detach=false --resolve-image never -c stack.yml shop");
  await p.expect("dark for a moment", ["check"], 1, /During the release, \d+ of \d+ passengers at machine \d got no answer/);
}
