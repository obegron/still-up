// SPOILERS for level swarm
import fs from "node:fs";
import { failed } from "./player.mjs";

const good = name => fs.readFileSync(new URL(`../levels/swarm/spoilers/good/${name}`, import.meta.url), "utf8");
const FOUND = "bookings asks seats at an address of the network ingress\n";
const begin = async p => { await p.expect("start", ["start", "swarm", "--dir", p.dir], 0, /1 of 4: No seats/); p.write("found.txt", FOUND); await p.expect("found", ["check"], 0, /two doors.*2 of 4/); };
const out = p => p.sh("sh system.sh");
const anew = p => p.sh("docker stack rm ferry; for i in $(seq 60); do docker network ls | grep -q ferry_ || break; sleep 1; done; sleep 2; sh system.sh");
const NETWORK = "  inside: { driver: overlay }", mtu = (name, n) => `  ${name}: { driver: overlay, driver_opts: { com.docker.network.driver.mtu: "${n}" } }`;
const ON2 = "placement: { constraints: [node.hostname == tinydock-2] }", ON1 = ON2.replace("k-2", "k-1");
const noDirectory = p => p.write("stack.yml", p.read("stack.yml").replace(/  directory:\n[^]*?\n\n/, "\n"));

export async function right(p) {   // one fault after the other
  await p.expect("start", ["start", "swarm", "--dir", p.dir], 0, /1 of 4: No seats/);
  const names = [await p.game("run", "hostname"), await p.game("run", "2", "hostname")].map(r => r.out.trim()); if (!names.every(Boolean) || names[0] === names[1]) failed(`run 2 is not in another machine: ${names}`);
  await p.expect("no third machine", ["run", "3", "hostname"], 1, /machines 1 to 2.*run 2/);
  await p.expect("no file", ["check"], 1, /no file found\.txt/);
  p.write("found.txt", FOUND.replace("ingress", "ferry_inside")); await p.expect("wrong network", ["check"], 1, /not one of the network ferry_inside/);
  p.write("found.txt", FOUND); await p.expect("found", ["check"], 0, /two doors.*2 of 4/);
  await p.expect("nothing done", ["check"], 1, /Nes: somebody wanted the page with the free seats, and got an error.*Hamre: somebody/);
  p.write("ferry/ferry.mjs", good("ferry.mjs")); noDirectory(p); await out(p); await p.expect("front", ["check"], 0, /Forty-one seats.*3 of 4/);
  await p.expect("only small answers", ["check"], 1, /Nes: somebody wanted the timetable/);
  p.edit("stack.yml", [NETWORK, mtu("shores", 1400)], ["[inside]", "[shores]"]); await out(p); await p.expect("timetable", ["check"], 0, /1200 boats.*4 of 4/);
  await p.expect("all in Hamre", ["check"], 1, /The machine in Hamre was gone.*in Nes: somebody wanted/);
  p.write("stack.yml", good("stack.yml")); await anew(p); await p.expect("alone", ["check"], 0, /Level solved/);
}
export async function other(p) {   // keeps the directory, on both shores, and the captain has a door of the machine itself
  await begin(p);
  p.edit("stack.yml", ['["8081:8000"]', "[{ target: 8000, published: 8081, mode: host }]"], [ON2, "mode: global"], [ON1, "mode: global"], ["replicas: 2", "mode: global"], [NETWORK, mtu("inside", 1300)]);
  p.edit("ferry/ferry.mjs", ['import os from "node:os";', 'import os from "node:os";\nimport dns from "node:dns/promises";'], ["agent: false }", "agent: false, signal: AbortSignal.timeout(6000) }"],
    ["async function call(", "const call = (...args) => once(...args).catch(() => once(...args));\nasync function once("],
    ['    try { await ask("directory", `/${NAME}/${ownAddress()}`, "PUT"); return; }\n    catch { await new Promise(done => setTimeout(done, 1000)); }',
      '    const all = await dns.lookup("tasks.directory", { all: true, family: 4 }).catch(() => []);\n    await Promise.all(all.map(one => ask(one.address, `/${NAME}/${ownAddress()}`, "PUT").catch(() => {})));\n    await new Promise(done => setTimeout(done, 1000));']);
  await anew(p); await p.expect("front", ["check"], 0, /3 of 4/); await p.expect("timetable", ["check"], 0, /4 of 4/); await p.expect("alone", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // three half repairs
  await begin(p);
  p.edit("ferry/ferry.mjs", ["/^(127|172)\\./.test(address)", '/^(127|172)\\./.test(address) && address.startsWith("10.213.1.")']); await out(p);
  await p.expect("the directory forgets", ["check"], 1, /All was well, until we started every service again/);
  p.write("ferry/ferry.mjs", good("ferry.mjs")); noDirectory(p); p.edit("stack.yml", [NETWORK, mtu("shores", 1450)], ["[inside]", "[shores]"]); await out(p); await p.expect("front", ["check"], 0, /3 of 4/);
  await p.expect("smaller, but not enough", ["check"], 1, /Nes: somebody wanted the timetable/);
  p.edit("stack.yml", ["shores", "fjord"], ['"1450"', '"1400"'], [ON2, "replicas: 2"]); await out(p); await p.expect("timetable", ["check"], 0, /4 of 4/);
  await p.expect("two, but not one on each", ["check"], 1, /The machine in (Nes was gone\. A minute later and more, in Hamre|Hamre was gone\. A minute later and more, in Nes): somebody/);
}
