// SPOILERS for level quiet
import fs from "node:fs";
import { failed } from "./player.mjs";
import { night } from "../levels/quiet/spoilers/world.mjs";

const good = name => fs.readFileSync(new URL(`../levels/quiet/spoilers/good/${name}`, import.meta.url), "utf8"), BOARD = "curl -s http://127.0.0.1:8060/", FINE = /Three lamps are still red.*2 of 3/, left = n => new RegExp(`until six.*${n} will go wrong`);
async function begin(p, ...real) {
  let seed = 1 + Math.floor(Math.random() * 1e6); while (!real.every(lamp => night(seed).real.includes(lamp))) seed++;
  p.env.STILL_UP_SEED = String(seed); const now = night(seed); console.log(`     ${p.dir.split("/").at(-2)}: night ${seed}, ${now.real.join(" and ")}, ${now.silent} is silent, ${now.calmPier}`);
  await p.expect("start", ["start", "quiet", "--dir", p.dir], 0, /^(?![^]*Not everything answers)[^]*1 of 3: Five red lamps/);
  const red = [...(await p.sh(BOARD)).out.matchAll(/^RED +\S+ +(\S+)/gm)].map(m => m[1]).join(" "); if (red !== "copy tide pier-3 key pump-2") failed(`quiet: these lamps are red at the beginning: ${red}`);
  return now;
}
const REPAIR = {
  copy: p => p.sh("docker exec board rm /harbour/archive.lock"),
  tide: p => p.edit("tide.conf", [" cm\n", "\n"]),
  "pier-3": p => p.sh("docker start pier-3"),
  key: (p, now) => p.edit("keys.conf", [now.oldWord, now.word]),
  "pump-2": p => p.sh("curl -s -X PUT -d '{\"on\":true}' http://127.0.0.1:8061/1"),
};
const wake = (p, now) => p.sh(`docker restart ${now.silent}`), pump2 = (p, on) => p.sh(`curl -s -X PUT -d '{"on":${on}}' http://127.0.0.1:8061/2`);
async function end(p) {   // the second and the third task, in one go
  p.write("change.mjs", good("change.mjs")); await p.expect("change", ["check"], 0, /Seven harbours of seven.*3 of 3/);
  p.write("board.json", fs.readFileSync(new URL("../levels/quiet/files/board.json", import.meta.url), "utf8")); p.write("rules.mjs", good("rules.mjs"));
}

export async function right(p) {
  const now = await begin(p, "copy", "pier-3"); await p.expect("nothing done", ["check"], 1, left("three things"));
  await REPAIR.copy(p); await p.expect("the copy", ["check"], 1, left("two things")); await REPAIR["pier-3"](p); await p.expect("only the green one", ["check"], 1, left("one thing"));
  await wake(p, now); await p.expect("lamps", ["check"], 0, FINE);
  if (!/Ready\. As planned\.[^]*code 0[^]*pier 1: free\s+pier 2: free/.test((await p.sh("sh model.sh")).out)) failed("quiet: Cron's program is not right in his model");
  await p.expect("ten times of ten", ["check"], 1, /We have tried change\.mjs in a harbour/);
  p.write("change.mjs", good("change.mjs")); if (!/code 0[^]*pier 1: free\s+pier 2: free/.test((await p.sh("sh model.sh")).out)) failed("quiet: the good program is not right in the model");
  await p.expect("change", ["check"], 0, /Seven harbours of seven.*3 of 3/);
  await p.expect("the board of Pip", ["check"], 1, /Its lamp is green/);
  const { quiet, ...own } = JSON.parse(p.read("board.json"))[now.silent]; if (!quiet) failed("quiet: Pip has made nothing quiet");
  p.edit("board.json", [', "quiet": true', ""]); await p.expect("only what Pip has told", ["check"], 1, new RegExp(`"${now.turned.name}" has reported .* ago\\. Its lamp is green`));
  p.write("board.json", fs.readFileSync(new URL("../levels/quiet/files/board.json", import.meta.url), "utf8")); await p.expect("silence", ["check"], 1, /nothing since then/);
  p.write("rules.mjs", good("rules.mjs")); await p.expect("the pump that rests", ["check"], 1, /water in the cellar rises, as somebody has switched off a pump/);
  await pump2(p, true); await p.expect("board", ["check"], 0, /all of them are right.*Level solved/);
}
export async function other(p) {
  const now = await begin(p, "key", "pump-2"); await REPAIR.key(p, now); await REPAIR["pump-2"](p); await wake(p, now); await p.expect("lamps", ["check"], 0, FINE);
  await end(p); await pump2(p, true); await p.expect("board", ["check"], 0, /Level solved/);
}
export async function third(p) {   // the scanner is switched on again, and takes its name away itself
  const now = await begin(p, "copy", "tide"); await p.sh("sh system.sh scanner; sleep 9"); await REPAIR.tide(p); await p.sh(`sh system.sh ${now.silent}; sleep 14`); await p.expect("lamps", ["check"], 0, FINE);
}
export async function harm(p) {   // what always helps. The machine remembers for a second what it has read in our files, so before the second key there is a pause
  const now = await begin(p, "tide", "key"), back = () => p.expect("back", ["reset"], 0, /1 of 3/);
  await p.sh("docker start pier-3; sleep 2"); await p.expect("the gate", ["check"], 1, /gate of pier 3 is open.(?!.*reset)/); await p.sh("docker stop pier-3");
  await REPAIR["pump-2"](p); await p.expect("the crane", ["check"], 1, /crane has no current/); await p.sh("curl -s -X PUT -d '{\"on\":false}' http://127.0.0.1:8061/1");
  await pump2(p, false); await p.expect("a rest for the pump", ["check"], 1, /water in the cellar rises/); await pump2(p, true); await p.expect("all of it taken back", ["check"], 1, left("three things"));
  await p.sh("for i in $(seq 60); do docker exec board rm /harbour/archive.lock 2>/dev/null && break; sleep 0.5; done; sleep 8"); await p.expect("the name of the scanner", ["check"], 1, /half old and half new.*reset/); await back();
  await p.sh("docker restart copy; sleep 3"); await p.expect("the copy again", ["check"], 1, /started the copy of the archive again.*reset/); await back();
  await p.sh("docker exec keys sh /night/keys.sh now"); await REPAIR.key(p, now); await p.sh("sleep 2; docker exec keys sh /night/keys.sh now"); await p.expect("a new key", ["check"], 1, /three boats at sea see no weather/); await back();
  await p.sh("docker rm -f $(docker ps -aq); sh system.sh; sleep 5"); await p.expect("all of it again", ["check"], 1, /copy of the archive again.*gate of pier 3/); await back();
  await REPAIR.tide(p); await p.sh("sleep 26"); await REPAIR.key(p, now); await wake(p, now); await p.expect("and yet", ["check"], 0, FINE);
}
export async function wrong(p) {   // programs that are nearly right
  const now = await begin(p, "copy", "pump-2"); await REPAIR.copy(p); await REPAIR["pump-2"](p); await wake(p, now); await p.expect("lamps", ["check"], 0, FINE);
  const change = good("change.mjs"), like = async (what, from, to, pattern) => { if (!change.includes(from)) failed(`no ${from}`); p.write("change.mjs", change.replace(from, to)); await p.expect(what, ["check"], 1, pattern); };
  await like("nobody wakes the captain", "there ? 0 : 3", "0", /cannot be done.*ended with 0, and not with 3/);
  await like("not back", "[move] = there ?? back ?? []", "[move] = there ?? []", /then it cannot be done any more.*lies at pier \d now/);
  await like("breaks", "const harbour", "nonsense(); const harbour", /has ended with 1.*Its last words/);
  await end(p); await pump2(p, true); const rules = good("rules.mjs");
  p.write("rules.mjs", rules.replace("3 * usual[name]", "15")); await p.expect("the same patience for all", ["check"], 1, /"water" has reported \d+, .*Its lamp is red/);
  p.write("rules.mjs", rules.replace("last.value < below", "last.value <= below")); await p.expect("one too many", ["check"], 1, /"fog" has reported 200, \d minutes? ago\. Its lamp is red/);
  p.write("rules.mjs", "export const nothing = 1;\n"); await p.expect("no look", ["check"], 1, /rules\.mjs has no look any more/);
  p.write("rules.mjs", rules); await p.expect("and yet", ["check"], 0, /Level solved/);
}
