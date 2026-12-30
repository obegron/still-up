// SPOILERS for level fifty
import fs from "node:fs";
import { cabinets, lastNight, night } from "../levels/fifty/spoilers/world.mjs";

const goodAlarm = fs.readFileSync(new URL("../levels/fifty/spoilers/good/alarm.mjs", import.meta.url), "utf8");
const good = fs.readFileSync(new URL("../levels/fifty/spoilers/good/controller.mjs", import.meta.url), "utf8");
async function begin(p, trick, ...ways) {
  let seed = 1 + Math.floor(Math.random() * 1e6); while (!ways.every(w => night(seed).ways.includes(w)) || trick && night(seed).trick !== trick) seed++;
  p.env.STILL_UP_SEED = String(seed); console.log(`     ${p.dir.split("/").at(-2)}: night ${seed}, ${ways.join(", ")} ${trick ?? ""}`);
  await p.expect("start", ["start", "fifty", "--dir", p.dir], 0, /^(?![^]*Not everything answers)[^]*1 of 4: Fifty degrees/); return seed;
}
const key = (p, who = "nox") => JSON.parse(p.read("keys.json")).people[who];
// Sets everything back by way of the centre, as Knut does
const setBack = (p, seed) => p.sh(cabinets(seed).map(c => `curl -s -o /dev/null -X PUT -H 'x-key: ${key(p)}' -d '{"set":${c.set}}' http://127.0.0.1:8070/cabinets/${c.id}`).join("\n"));
const change = (p, name, how) => { const all = JSON.parse(p.read(name)); how(all); p.write(name, JSON.stringify(all, null, 2)); };
const close = {
  service: p => change(p, "keys.json", all => { delete all.people.service; }),
  open: (p, seed) => change(p, `shops/${night(seed).open}.json`, own => { own.remote = "key"; }),
  timetable: (p, seed) => change(p, `shops/${night(seed).timetable}.json`, own => { own.timetable = own.timetable.filter(t => t.what === "defrost" && t.every === 20); }),
};
const lost = (p, list) => p.write("lost.txt", list.join("\n") + "\n");

export async function right(p) {   // one after the other
  const seed = await begin(p, undefined, "service", "open"), all = cabinets(seed), list = lastNight(seed).lost;
  await p.expect("nothing done", ["check"], 1, /is set to 50, and it should be/);
  await setBack(p, seed); await p.expect("only set back", ["check"], 1, /Somebody from outside, whom nobody knows, has set/);
  close.service(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("one of two", ["check"], 1, new RegExp(`has set ${night(seed).open}-`));
  close.open(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("stop", ["check"], 0, /All blue.*2 of 4/);
  await p.expect("no list", ["check"], 1, /There is no lost.txt/);
  lost(p, all.map(c => c.id)); await p.expect("all of it away", ["check"], 1, /^(?![^]*somebody buys)[^]*throws food away that is still good/);
  p.write("lost.txt", "\n"); await p.expect("nothing away", ["check"], 1, /^(?![^]*throws food)[^]*somebody buys food that is lost/);
  lost(p, list); await p.expect("food", ["check"], 0, /3 of 4/);
  await p.expect("the old alarm", ["check"], 1, /was not called|the telephone rang \d+ times/); p.write("alarm.mjs", goodAlarm); await p.sh("sh system.sh"); await p.expect("alarm", ["check"], 0, /for a good reason.*4 of 4/);
  await p.expect("the old controller", ["check"], 1, /the centre is away, and so the shop does not cool at all/);
  p.write("controller.mjs", good); await p.sh("sh system.sh"); await p.expect("sturdy", ["check"], 0, /The freezer has looked at them.*Level solved/);
}
export async function other(p) {   // without its own way in, and with new keys for everybody
  const seed = await begin(p, "defrost", "open", "timetable"); await p.expect("nothing done", ["check"], 1, /is set to 50/);
  p.edit("system.sh", [" -p 8001:8000", ""]); change(p, "keys.json", all => { all.shops = "another-key-of-the-shops"; for (const who in all.people) all.people[who] += "-new"; });
  await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("the timetable is still there", ["check"], 1, /is set right, and measured at .* It gets warm again and again/);
  close.timetable(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("stop", ["check"], 0, /2 of 4/);
  p.write("lost.txt", [...lastNight(seed).lost].reverse().join("\r\n")); await p.expect("food", ["check"], 0, /3 of 4/);
  // Another alarm: it counts its looks, and has one list for everything that is wrong now
  p.write("alarm.mjs", `const seen = {}, before = {}, same = {}; setInterval(async () => {
  const wrong = {}; let all; try { all = await (await fetch("http://centre:8070/", { signal: AbortSignal.timeout(900) })).json(); } catch { wrong.centre = 10; }
  if (all) for (const shop in all) if (typeof all[shop] === "string") wrong[shop] = 10; else for (const c of all[shop]) {
    if (c.measured > (c.kind === "frozen" ? -15 : 8)) wrong[c.id] = 10; same[c.id] = before[c.id] === c.measured ? (same[c.id] ?? 0) + 1 : 0; before[c.id] = c.measured; if (same[c.id] >= 30) wrong[c.id] = 1;
  }
  for (const id in seen) if (!(id in wrong)) delete seen[id];
  for (const id in wrong) { const s = seen[id] ??= { n: 0 }; if (++s.n < wrong[id] || s.told) continue; s.told = true; fetch("http://phone:8060/", { method: "POST", body: JSON.stringify({ about: id, text: "wrong" }) }).then(r => { s.told = r.ok; }, () => { s.told = false; }); }
}, 1000);`); await p.expect("alarm", ["check"], 0, /4 of 4/);
  // Another controller: it does not trust the lines of others, and asks the centre all the time
  p.edit("controller.mjs", ["for (;;) {\n  try {", "const fits = (c, set) => typeof set === \"number\" && (c.kind === \"frozen\" ? set >= -25 && set <= -18 : set >= 0 && set <= 5);\nsetInterval(async () => {\n  try {"], ["for (const c of cabinets) c.set = settings[c.id]; break; }", "for (const c of cabinets) if (fits(c, settings[c.id])) c.set = settings[c.id]; }"],
    ["log(\"the centre does not answer. I wait\"); await sleep(2000); }\n}", "log(\"the centre does not answer\"); }\n}, 5000);"], ["  if (cabinet.set !== set) log", "  if (!fits(cabinet, set)) throw new Error(\"No.\");\n  if (cabinet.set !== set) log"], ["if (what === \"set\") change", "if (what === \"set\" && fits(c, to)) change"], ["if (what === \"defrost\") {", "if (what === \"defrost\" && every >= 10) {"]);
  await p.sh("sh system.sh"); await p.expect("sturdy", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // what only seems to help
  const seed = await begin(p, "set", "service", "timetable"), at = night(seed).timetable, own = p.read(`shops/${at}.json`), keys = p.read("keys.json");
  await p.sh("docker stop -t 1 centre"); await p.expect("the plug", ["check"], 1, /The centre does not answer/); 
  change(p, "keys.json", all => { all.people = { nox: all.people.nox }; }); close.timetable(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("nobody else may", ["check"], 1, /Siv has no key any more/);
  p.write("keys.json", keys); close.service(p, seed); change(p, `shops/${at}.json`, all => { all.timetable = []; }); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("no timetable at all", ["check"], 1, /do not defrost any more/);
  p.write(`shops/${at}.json`, own); close.timetable(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("stop", ["check"], 0, /2 of 4/);
  const { fates, lost: list } = lastNight(seed), as = f => Object.keys(fates).filter(id => f.includes(fates[id]));
  lost(p, as(["long", "twice", "door"])); await p.expect("without rule 4", ["check"], 1, /somebody buys/);
  lost(p, [...list, ...as(["wish"])]); await p.expect("by what was set", ["check"], 1, /throws food away/); lost(p, ["all of them"]); await p.expect("words", ["check"], 1, /does not know what "all of them" is/);
  lost(p, list); await p.expect("food", ["check"], 0, /3 of 4/);
  p.write("alarm.mjs", goodAlarm); await p.expect("alarm", ["check"], 0, /4 of 4/);
  p.write("controller.mjs", good.replace('attempt(c, to, "the timetable")', 'change(c, to, "the timetable")')); await p.expect("so shocked that it stops", ["check"], 1, /does not answer any more, and nothing is cooled/);
  p.write("controller.mjs", good.replace('attempt(c, settings?.[c.id], "the centre")', "c.set = settings[c.id]")); await p.expect("the centre is always right", ["check"], 1, /The shop has believed it/);
  p.write("controller.mjs", good.replace("!(minutes - c.last < 10)", "true")); await p.expect("only settings have limits", ["check"], 1, /defrosted every minute.* was defrosted \d+ times/);
  p.write("controller.mjs", good.replace("chilled: [0, 5]", "chilled: [-25, 5]")); await p.expect("one limit for all", ["check"], 1, /chilled food at -20 is not allowed, and the shop said yes/);
  p.write("controller.mjs", good.replace("set < from || set > to", "set <= from || set >= to")); await p.expect("too strict", ["check"], 1, /which is allowed\. Half an hour later, the shop has not/);
  p.write("controller.mjs", good); await p.expect("sturdy", ["check"], 0, /Level solved/);
}
export async function alarm(p) {   // alarms that ring too often, or not at all
  const seed = await begin(p, undefined, "open"); if (night(seed).ways.includes("service")) close.service(p); if (night(seed).timetable) close.timetable(p, seed);
  close.open(p, seed); await p.sh("sh system.sh"); await setBack(p, seed); await p.expect("stop", ["check"], 0, /2 of 4/); lost(p, lastNight(seed).lost); await p.expect("food", ["check"], 0, /3 of 4/);
  const no = async (what, pattern, ...pairs) => { let text = goodAlarm; for (const [from, to] of pairs) { if (!text.includes(from)) throw new Error(from); text = text.replace(from, to); } p.write("alarm.mjs", text); await p.expect(what, ["check"], 1, pattern); };
  await no("every minute", /the telephone rang \d+ times/, ["trouble.told ||", ""]);
  await no("at once, and only by what was set", /was not called/, ["< minutes * 1000", "< 0"], ["!(c.measured <= WARM[c.kind])", "c.set > WARM[c.kind]"]);
  await no("one try is enough", /engaged at first, and Siv was not called/, [")).ok;", ")) && true;"]);
  await no("no shop, no trouble", /did not answer for 24 minutes, and Siv was not called/, ["await report(shop, !Array.isArray(cabinets), 10, \"the shop does not answer\");", ""]);
}
