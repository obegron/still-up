// SPOILERS. The story, the hints and the checks of level fifty. Play it first.
import fs from "node:fs";
import path from "node:path";
import { SHOPS, cabinets, lastNight, night } from "./world.mjs";
export { make } from "./world.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms)), quote = text => `'${String(text).replaceAll("'", "'\\''")}'`, CENTRE = "http://127.0.0.1:8070";
const json = text => { try { return JSON.parse(text); } catch { return undefined; } }, file = (dir, name) => { try { return json(fs.readFileSync(path.join(dir, name), "utf8")); } catch { return undefined; } };
const TEST = "still-up-test";
// What Siv allows, and a setting that is allowed and is never the usual one
const ALLOWED = { frozen: [-25, -18], chilled: [0, 5] }, other = c => c.kind === "frozen" ? -18 : 5;

// Many requests to set something, one after the other: [{ url, set, key }] gives [{ code, now }]
async function put(vm, wishes) {
  const { out } = await vm.exec("sh", { input: wishes.map(({ url, set, key }) => `curl -s -m 10 -w '\\n#%{http_code}#\\n' -X PUT ${key === undefined ? "" : `-H ${quote(`x-key: ${key}`)}`} -d ${quote(JSON.stringify({ set }))} ${quote(url)}\n`).join("") });
  const parts = out.split(/\n#(\d+)#\n/); return wishes.map((_, i) => ({ code: Number(parts[2 * i + 1] ?? 0), now: json(parts[2 * i])?.set }));
}
// All cabinets as the centre sees them: { "vik-1": { set, measured, minutes, ... } }, and the shops that do not answer
async function look(vm) {
  const all = json((await vm.exec(`curl -s -m 10 ${CENTRE}/`)).out), silent = SHOPS.filter(shop => !Array.isArray(all?.[shop]));
  return { centre: !!all, silent, now: Object.fromEntries(SHOPS.flatMap(shop => silent.includes(shop) ? [] : all[shop].map(c => [c.id, c]))) };
}
const asleep = ({ centre, silent }) => !centre ? ["The centre does not answer."] : silent.map(shop => `The shop in ${shop} does not answer the centre. Nobody knows whether it cools.`);
const unusual = (all, now) => all.filter(c => now[c.id]?.set !== c.set).map(c => `${c.id} (${c.food}) is set to ${now[c.id]?.set ?? "nothing"}, and it should be ${c.set}.`);
const few = list => list.length > 4 ? [...list.slice(0, 3), `And ${list.length - 3} more.`] : list;

export const ready = async vm => { for (let i = 0; i < 60; i++) { const seen = await look(vm); if (!asleep(seen).length) return true; await sleep(1000); } return false; };
// They are here again. The timetable needs nobody
export async function after(vm, seed) {
  const { ways, open, timetable, service } = night(seed), all = cabinets(seed), of = shop => all.filter(c => c.id.startsWith(`${shop}-`));
  if (ways.includes("service")) await put(vm, SHOPS.filter(shop => shop !== open && shop !== timetable).flatMap(of).map(c => ({ url: `${CENTRE}/cabinets/${c.id}`, set: 50, key: service })));
  if (open) await put(vm, of(open).map(c => ({ url: `http://127.0.0.1:8001/cabinets/${c.id}`, set: 50 })));
}

// Everything is set as usual, the right people can change it, others cannot, and it stays like that while time goes by
async function calm({ vm, dir, seed, tell }) {
  const all = cabinets(seed), first = await look(vm), bad = asleep(first); if (bad.length) return bad;
  const wrong = unusual(all, first.now); if (wrong.length) return few(wrong);

  tell?.("Somebody tries it again, from outside");
  const ports = [...new Set([...(await vm.exec("docker ps --format '{{.Ports}}'")).out.matchAll(/:(\d+)->/g)].map(m => Number(m[1])))], { service } = night(seed);
  const tries = [8070, ...ports.filter(port => port !== 8070)].flatMap(port => [undefined, service].flatMap(key => SHOPS.map(shop => { const c = all.find(c => c.id.startsWith(`${shop}-`)); return { c, url: `http://127.0.0.1:${port}/cabinets/${c.id}`, set: other(c), key }; })));
  const got = await put(vm, tries), through = tries.filter((_, i) => got[i].code >= 200 && got[i].code < 300);
  if (through.length) { await put(vm, through.map(t => ({ ...t, set: t.c.set }))); return few([...new Set(through.map(t => `Somebody from outside, whom nobody knows, has set ${t.c.id} to ${t.set}.`))]); }

  tell?.("Nox, Siv and Knut set something, too");
  const people = file(dir, "keys.json")?.people; if (!people) return ["keys.json cannot be read."];
  for (const [i, name] of ["nox", "siv", "knut"].entries()) {
    const c = all.filter(c => c.id.startsWith(`${SHOPS[i]}-`))[1], url = `${CENTRE}/cabinets/${c.id}`, who = name[0].toUpperCase() + name.slice(1);
    if (!people[name]) return [`${who} has no key any more.`];
    const [{ code }] = await put(vm, [{ url, set: other(c), key: people[name] }]), changed = (await look(vm)).now[c.id]?.set === other(c); await put(vm, [{ url, set: c.set, key: people[name] }]);
    if (code !== 200 || !changed) return [`${who} wanted to set ${c.id} to ${other(c)} by way of the centre, with the right key, and it did not work.`];
  }

  tell?.("Twenty minutes go by in the shops");   // of theirs. It counts them, and not our seconds
  const from = (await look(vm)).now, passed = now => Math.min(...all.map(c => (now[c.id]?.minutes ?? 0) - (from[c.id]?.minutes ?? 0)));
  let seen, tooOften; for (let quiet = 0, most = 0; ;) {
    await sleep(1500); seen = await look(vm); const n = asleep(seen).length ? -1 : passed(seen.now);
    const changed = asleep(seen).length ? [] : unusual(all, seen.now); if (changed.length) return few(changed.map(text => `Nobody has done anything, and yet: ${text}`));
    if (n >= 21) { tooOften = all.filter(c => seen.now[c.id].defrosted - from[c.id].defrosted > n / 10 + 1); break; } if (n > most) { most = n; quiet = 0; } else if (++quiet > 20) return asleep(seen).length ? asleep(seen) : ["In one of the shops, time stands still. It does not cool any more."];
  }
  if (tooOften.length) return few(tooOften.map(c => `${c.id} (${c.food}) is set right, and measured at ${seen.now[c.id].measured}. It gets warm again and again, and nobody has set anything.`));
  const icy = SHOPS.filter(shop => all.some(c => c.id.startsWith(`${shop}-`) && c.kind === "frozen" && !(seen.now[c.id].defrosted > from[c.id].defrosted)));
  return icy.map(shop => `In ${shop}, the freezers do not defrost any more. In some days, they will be full of ice, and nothing in them is cold.`);
}

// What Siv sells, and what not
function food({ dir, seed }) {
  let text; try { text = fs.readFileSync(path.join(dir, "lost.txt"), "utf8"); } catch { return ["There is no lost.txt."]; }
  const lines = text.split(/\s*[\r\n]+\s*/).map(l => l.trim()).filter(Boolean), ids = cabinets(seed).map(c => c.id), strange = lines.find(l => !ids.includes(l)); if (strange) return [`Siv does not know what "${strange.slice(0, 40)}" is. One cabinet in each line, such as vik-1, and nothing else.`];
  const { lost } = lastNight(seed), wrong = [];
  if (lost.some(id => !lines.includes(id))) wrong.push("With this list, somebody buys food that is lost by Siv's rules.");
  if (lines.some(id => !lost.includes(id))) wrong.push("With this list, Siv throws food away that is still good.");
  return wrong;
}

// Fifteen cabinets, a centre and a telephone that do not exist, for the player's alarm. A minute is a second
const EVENTS = {   // what happens to a cabinet: [from, to] in minutes, and what the alarm must do
  attack: { warm: [[8, 40]], set: 50 }, door: { warm: [[8, 40]], engaged: 2 }, twice: { warm: [[5, 30], [38, 56]] }, still: { still: [5, 56] },
  short: { warm: [[10, 15], [22, 27]], quiet: true }, wish: { set: 50, quiet: true },
}, DARK = [[4, 8], [20, 44]], GONE = [58, 74], END = 78;
const world = plan => `const http = require("http"), plan = ${JSON.stringify(plan)}, DARK = ${JSON.stringify(DARK)}, GONE = ${JSON.stringify(GONE)}, calls = [], engaged = {}; let start;
const now = () => start ? (Date.now() - start) / 1000 : 0, within = (t, [a, b]) => t >= a && t < b;
http.createServer((q, r) => {
  if (q.url === "/calls") return r.end(JSON.stringify({ now: now(), calls }));
  if (!start) start = Date.now(); const t = now(); if (within(t, GONE)) return q.socket.destroy();
  const shops = {}; for (const c of plan.cabinets) {
    const e = c.event || {}, m = Math.floor(t), warm = (e.warm || []).some(w => within(t, w)), limit = c.kind === "frozen" ? -15 : 8, wobble = (m * 7 % 10) / 20 + (m % 2) / 100;
    const measured = e.still && within(t, e.still) ? c.set + 0.33 : warm ? limit + 2 + wobble : e.quiet && e.set ? limit - 1 + wobble : c.set + wobble;
    (shops[c.id.split("-")[0]] ??= []).push({ id: c.id, food: c.food, kind: c.kind, set: e.set ?? c.set, defrosted: Math.floor(m / 20), measured: Math.round(measured * 100) / 100, minutes: m });
  }
  if (DARK.some(d => within(t, d))) shops[plan.dark] = "does not answer";
  r.setHeader("content-type", "application/json"); r.end(JSON.stringify(shops));
}).listen(8070);
http.createServer(async (q, r) => {
  let body = ""; for await (const part of q) body += part; let about; try { about = String(JSON.parse(body).about); } catch { r.statusCode = 400; return r.end(); }
  const c = plan.cabinets.find(c => c.id === about); engaged[about] ??= c?.event?.engaged || 0; if (engaged[about] > 0) { engaged[about]--; r.statusCode = 503; return r.end(); }
  calls.push([about, Math.round(now())]); r.end();
}).listen(8060)`;
async function telephone({ vm, seed, tell }) {
  const dark = SHOPS[Math.floor(Math.random() * 3)], all = cabinets(seed), names = Object.keys(EVENTS), mixed = all.filter(c => !c.id.startsWith(dark)).map(c => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  const events = Object.fromEntries(mixed.map((c, i) => [c.id, names[i]])), plan = { dark, cabinets: all.map(c => ({ ...c, event: EVENTS[events[c.id]] })) }, clean = `docker rm -f ${TEST}-alarm ${TEST}-world >/dev/null 2>&1; docker network rm ${TEST} >/dev/null 2>&1; rm -rf /tmp/${TEST}`;
  try {
    tell?.("A quiet evening, in shops that we have built for a test");
    await vm.mustExec(`${clean}; mkdir /tmp/${TEST} && cat > /tmp/${TEST}/world.cjs && docker network create ${TEST} >/dev/null && docker run -d --init --name ${TEST}-world --network ${TEST} --network-alias centre --network-alias phone -p 127.0.0.1:8099:8070 -v /tmp/${TEST}:/w:ro node:24-alpine node /w/world.cjs >/dev/null && for i in $(seq 60); do curl -s -m 5 -o /dev/null http://127.0.0.1:8099/calls && break; sleep 0.5; done; docker run -d --init --name ${TEST}-alarm --network ${TEST} --tmpfs /data -v /mnt/host:/fjell:ro node:24-alpine node /fjell/alarm.mjs >/dev/null`, { input: world(plan) });
    let seen; for (let asleep = 0, told = false; ;) {
      seen = json((await vm.exec("curl -s -m 5 http://127.0.0.1:8099/calls")).out);
      if (!seen?.now && ++asleep > 15) return ["In a test, the alarm has never asked the centre for anything."];
      if (seen?.now > 8 && !told) { told = true; tell?.("It gets warm in some places, and Siv is asleep"); }
      if (seen?.now >= END) break; await sleep(2000);
    }
    const wrong = [], of = about => seen.calls.filter(c => c[0] === about).map(c => c[1]), food = id => { const c = all.find(c => c.id === id); return `${c.id}, ${c.food}`; };
    // Each trouble is one call: not before `after` minutes of it, and not after its end
    const judge = (about, troubles, after, what) => {
      const calls = of(about), each = troubles.map(([a, b]) => calls.filter(t => t >= a + after - 2 && t <= b + 2).length), rest = calls.length - each.reduce((a, b) => a + b, 0);
      if (each.some(n => !n)) wrong.push(`${what}, and Siv was not called${each.some(n => n) ? " each time" : ""}.`); else if (each.some(n => n > 1)) wrong.push(`${what}, and the telephone rang ${calls.length} times. Siv has thrown it into the fjord.`); else if (rest) wrong.push(`${what}. Siv was called too early, or when it was over.`);
    };
    for (const c of all) {
      const e = EVENTS[events[c.id]], name = events[c.id];
      if (!e || e.quiet) { if (of(c.id).length) wrong.push(name === "short" ? `${food(c.id)}: somebody has left the door open for five minutes, twice, and Siv was called.` : `${food(c.id)}: it was cold enough all the time, and Siv was called.`); }
      else if (e.still) judge(c.id, [e.still], 30, `${food(c.id)}: the thermometer has said exactly the same for 50 minutes`);
      else judge(c.id, e.warm, 10, `${food(c.id)}: it was too warm for ${e.warm.map(([a, b]) => b - a).join(" minutes, and later for ")} minutes${e.engaged ? ", and the telephone was engaged at first" : ""}`);
    }
    judge(dark, DARK.slice(1), 10, `The shop in ${dark} did not answer for 24 minutes`); judge("centre", [GONE], 10, "The centre did not answer for 16 minutes");
    for (const shop of SHOPS.filter(shop => shop !== dark)) if (of(shop).length) wrong.push(`Siv was called about the shop in ${shop}, and nothing was wrong with the shop.`);
    return few(wrong);
  } finally { await vm.exec(clean); }
}

// A controller of the player's, in a shop that does not exist: without a centre, with a timetable and a centre that want nonsense
async function sturdy({ vm, dir, seed, tell }) {
  const own = file(dir, "shops/vik.json"), key = file(dir, "keys.json")?.shops, all = cabinets(seed).filter(c => c.id.startsWith("vik-")); if (!own || !key) return ["keys.json or shops/vik.json cannot be read."];
  const clean = `docker rm -f ${TEST}-shop ${TEST}-centre >/dev/null 2>&1; docker network rm ${TEST} >/dev/null 2>&1; rm -rf /tmp/${TEST}`, say = text => `In a shop that we have built for a test: ${text}`;
  try {
    tell?.("A shop starts, and the centre is not there");
    const nonsense = { ...own, timetable: [...own.timetable ?? [], { every: 3, what: "set", cabinets: "all", to: 50 }, { every: 1, what: "defrost", cabinets: "all" }] };
    await vm.mustExec(`${clean}; cp -r /mnt/host /tmp/${TEST} && cat > /tmp/${TEST}/shops/vik.json && docker network create ${TEST} >/dev/null && docker run -d --init --name ${TEST}-shop --network ${TEST} --tmpfs /data -e SHOP=vik -v /tmp/${TEST}:/fjell:ro node:24-alpine node /fjell/controller.mjs >/dev/null`, { input: JSON.stringify(nonsense) });
    const host = (await vm.exec(`docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' ${TEST}-shop`)).out.trim(), url = `http://${host || "127.0.0.1"}:8000`;
    const see = async () => { const list = json((await vm.exec(`curl -s -m 5 ${url}/cabinets`)).out); return Array.isArray(list) ? Object.fromEntries(list.map(c => [c.id, c])) : undefined; };
    const runs = async () => (await vm.exec(`docker inspect -f "{{.State.Running}}" ${TEST}-shop`)).out.trim() === "true", minutes = now => now?.[all[0].id]?.minutes ?? -1, until = async good => { for (let quiet = 0, most = -1; ;) { const now = await see(); if (now && good(now)) return now; if (minutes(now) > most) { most = minutes(now); quiet = 0; } else if (++quiet > 25) return undefined; if (most > 60 || !now && !await runs()) return undefined; await sleep(1000); } };
    if (!await until(now => minutes(now) >= 0)) return [say("the centre is away, and so the shop does not cool at all.")];
    const later = await until(now => minutes(now) >= 25); if (!later) return [say("somebody has written into its timetable that everything is to be set to 50. Since then it does not answer any more, and nothing is cooled.")];
    let wrong = unusual(all, later); if (wrong.length) return [say("the centre is away, and somebody has written into its timetable that everything is to be set to 50."), ...few(wrong)];
    const often = all.find(c => later[c.id].defrosted > later[c.id].minutes / 10 + 1); if (often) return [say(`somebody has written into its timetable that everything is to be defrosted every minute. ${often.id} was defrosted ${later[often.id].defrosted} times in ${later[often.id].minutes} minutes, and is at ${later[often.id].measured} degrees.`)];
    const icy = all.find(c => c.kind === "frozen" && !later[c.id].defrosted); if (icy) return [say(`${icy.id} is frozen food, and was not defrosted once in ${later[icy.id].minutes} minutes.`)];

    tell?.("The centre is back, and has been drinking");
    const settings = Object.fromEntries(all.map((c, i) => [c.id, [other(c), 50, "warm", null, -273][i]])), asked = `require("http").createServer((q, r) => { r.setHeader("content-type", "application/json"); r.end(${quote(JSON.stringify(settings)).replaceAll("'", "`")}); }).listen(8070)`;   // and it has forgotten the sixth
    await vm.mustExec(`docker run -d --init --name ${TEST}-centre --network ${TEST} --network-alias centre node:24-alpine node -e ${quote(asked)} >/dev/null`);
    const since = minutes(await see()), now = await until(now => now[all[0].id].set === other(all[0]) || minutes(now) > since + 30);
    if (!now) return [say("since the centre is back, the shop does not answer any more.")];
    if (now[all[0].id].set !== other(all[0])) return [say(`the centre is back, and wants ${all[0].id} at ${other(all[0])}, which is allowed. Half an hour later, the shop has not asked for it.`)];
    wrong = unusual(all.slice(1), now); if (wrong.length) return [say("the centre is back, and some of what it wants is nonsense. The shop has believed it."), ...few(wrong)];

    tell?.("Somebody has the right key, and wrong wishes");
    const frozen = all.find(c => c.kind === "frozen"), chilled = all.find(c => c.kind === "chilled"), of = (c, sets, ok) => sets.map(set => ({ c, set, ok, key, url: `${url}/cabinets/${c.id}` }));
    const wishes = [...of(frozen, [50, 4, -17.9, -25.1, -60], false), ...of(chilled, [50, -20, 5.1, -0.1, 9], false), ...of(frozen, [...ALLOWED.frozen, frozen.set], true), ...of(chilled, [...ALLOWED.chilled, chilled.set], true)], got = await put(vm, wishes);
    return few(wishes.flatMap(({ c, set, ok }, i) => { const yes = got[i].code >= 200 && got[i].code < 300; return !got[i].code ? [say(`somebody wanted ${c.kind} food at ${set}, and got no answer.`)] : yes === ok && (!ok || got[i].now === set) ? [] : [say(`${c.kind} food at ${set} is ${ok ? "allowed, and the shop did not do it" : "not allowed, and the shop said yes"}.`)]; }));
  } finally { await vm.exec(clean); }
}
async function night2(all) {
  const { vm, dir, seed, tell } = all, wrong = await sturdy(all); if (wrong.length) return wrong;
  tell?.("A power cut"); await vm.exec("docker rm -f -v centre shop-vik shop-hamre shop-nes alarm phone >/dev/null 2>&1; sh system.sh");
  if (!await ready(vm)) return ["After a power cut and  sh system.sh, not everything answers again."];
  if ((await vm.exec(`docker inspect -f "{{.State.Running}}" alarm`)).out.trim() !== "true") return ["After a power cut and  sh system.sh, the alarm does not run."];
  tell?.("Somebody has found Siv's key"); const list = cabinets(seed), siv = file(dir, "keys.json")?.people?.siv;
  await put(vm, SHOPS.map(shop => list.find(c => c.id.startsWith(`${shop}-`))).map(c => ({ url: `${CENTRE}/cabinets/${c.id}`, set: 50, key: siv ?? "" })));
  const seen = await look(vm), bad = asleep(seen); if (bad.length) return bad;
  const fifty = unusual(list, seen.now); if (fifty.length) return ["Somebody has found Siv's key, and wanted fifty degrees in every shop.", ...few(fifty)];
  return calm(all);
}

export const goals = [
  {
    id: "stop", title: "Fifty degrees",
    message: `Thursday, 03:20. Fjell & Fisk has three shops, in Vik, in Hamre and in Nes. Between them there is a lot of fjord, and at night there is nobody in any of them.

SIV, who runs the shops: Last night, my freezers were hot. Up to fifty degrees. Plus fifty! I found it out at six, from the smell.

KNUT, who repairs the freezers: I thought that something was broken. I have set them all back, and they were fine. They are very good freezers.

NOX, on call every night: It is happening again. Right now.

SIV: Then pull the plug!

KNUT: Then they are warm as well.

MOTH, very quietly: The lamps are red. I don't like the red ones.`,
    expressions: {
      "NOX, on call every night": "shocked",
      "SIV, who runs": "frustrated",
      "KNUT, who repairs": "proud",
      "SIV: Then pull": "frustrated",
      "KNUT: Then they": "worried",
      "MOTH, very quietly": "worried",
    },
    goal: `Stop it, and do not stop the shops. All cabinets must be set again as in cabinets.json, get cold, and stay like that. Whoever did it must not be able to do it again, in any of the three shops.

What must go on: Nox, Siv and Knut can still set everything by way of the centre, also from home, and the frozen ones still defrost every twenty minutes, as Knut has made it.

The centre is at  curl http://127.0.0.1:8070/  and has all cabinets.  curl -X PUT -H 'x-key: KEY' -d '{"set":-20}' http://127.0.0.1:8070/cabinets/vik-1  sets one, and Nox lends you a key: it is in keys.json. After a change to the files:  sh system.sh. In this world, a minute in the shops takes a second. The cabinets are empty tonight, so nothing gets lost while you think.`,
    hints: [
      "Everybody who sets something is written down:  docker logs shop-vik , and the same for the others and for the centre. Not all of them came the same way.",
      "Is there somebody in keys.json whom nobody has mentioned? Can a shop be reached without going through the centre:  docker ps  shows the open ports? And is there somebody who never has to come in, as they have left something behind? Compare the three files in shops/.",
      "There are two ways in, of these three: a key from the factory that everybody can guess, a shop with \"remote\": \"open\" and a port of its own, and a line in a timetable. Close them, run  sh system.sh,  and only then set the cabinets right.",
      "If a cabinet is set right and gets warm all the same, look at its  defrosted . And the centre remembers what was set last, also after a restart. So set each one of them by way of the centre, for example in a loop, with the numbers from cabinets.json. Leave the lines with \"defrost\" where they are.",
    ],
    async check(all) { const wrong = await calm(all); return wrong.length ? { wrong } : { right: "Somebody has tried it again, for a while, and has gone away. Moth: \"All blue. That is a good colour.\"" }; },
  },
  {
    id: "food", title: "Is it still good?",
    message: `04:30.

SIV: All the food of last night is in the cold lorry behind the shop in Vik. Eighteen cabinets full. At seven, we open. What can I sell?

KNUT: Everything! They were at the right temperature when I left.

SIV: And before?

KNUT: Before, I was asleep.

NOX: We could throw all of it away. Then we are safe.

SIV: That is the food of three villages. I throw away what is lost, and not a single fish more. The rules are in RULES.md.

MOTH: Some of the thermometers are lying. They don't mean it.`,
    expressions: {
      "NOX: We could": "worried",
      "SIV: All the food": "worried",
      "KNUT: Everything!": "proud",
      "SIV: And before?": "frustrated",
      "SIV: That is the food": "frustrated",
      "MOTH: Some of the thermometers": "worried",
    },
    goal: `Write lost.txt: the cabinets whose food of last night is lost, one in each line, such as vik-1, and nothing else.

What was measured is in last-night.csv, what is in the cabinets is in cabinets.json, and Siv's rules are in RULES.md. There is no Python in the machine, but there is awk, and there is Node in a container:  docker run --rm -v "$PWD:/w" -w /w node:24-alpine node my.mjs. The folder is also on your own computer.`,
    hints: [
      "Do not look at what was set. Some cabinets were set to 50 and hardly got warm, and one got warm without anybody setting anything.",
      "\"All in all\" means that the minutes are added up, also when it was cold in between. One line stands for five minutes, and exactly 60 minutes would still be allowed.",
      "(F - 32) * 5 / 9 = C. The unit is written behind each number.",
      "Then there is rule 4. Look for the same number, written in the same way, in line after line of one cabinet, for an hour or longer. And look for cabinets that have fewer lines than the others.",
    ],
    async check(all) { const wrong = food(all); return wrong.length ? { wrong } : { right: "Siv has opened at seven, with fewer fish than usual, and all of them good. Knut has bought the ice cream that nobody is allowed to sell, \"for the thermometer\"." }; },
  },
  {
    id: "alarm", title: "Why did nobody call me?",
    message: `Thursday, 09:00.

SIV: One question. Fifty degrees, for hours, in my shops. Why did nobody call me?

KNUT: There is an alarm! I have built it myself. In three years, it has not been wrong once.

NOX: In three years, it has not said anything.

KNUT: That is how good my freezers are! I have looked into its book, for all of the night. "All is well." Every minute.

SIV: All is WELL?

MOTH: It was not lying. It has asked, and that was the answer.`,
    goal: `alarm.mjs must call Siv when food is in danger, and let Siv sleep when it is not. A call is what  call  does in there now:  about  is a cabinet, a shop such as vik, or centre.

Call when a cabinet has been too warm for ten minutes without a break: frozen food above -15, chilled food above 8. Call when a shop or the centre has not answered for ten minutes, once about the shop or the centre, and not about everything in it. And call when a thermometer has said exactly the same for half an hour. Do not wait much longer than that.

Each trouble is one call, and not one every minute. If it was over and comes again, that is a new one. If the telephone is engaged (any answer but 200), try again a minute later.

A minute is a second here. We try your alarm.mjs in shops of our own, for a bit more than an hour of theirs. In yours,  docker logs alarm  is its book, and  docker logs phone  is what Siv hears.`,
    expressions: {
      "NOX: In three years": "frustrated",
      "SIV: One question": "frustrated",
      "KNUT: There is an alarm": "proud",
      "KNUT: That is how good": "proud",
      "SIV: All is WELL?": "shocked",
    },
    hints: [
      "Read the one line that decides whether Siv is called, and put in the numbers of that night: what was set, and what was measured? The alarm compares with something that the others could change.",
      "What does the centre say about a shop that does not answer? Look at centre.mjs. Then think about what  for (const c of \"does not answer\")  does in alarm.mjs. It is no error, and that is the problem.",
      "Remember, for each cabinet, each shop and the centre, since when something is wrong, and whether Siv knows already. A Map is enough. When it is good again, forget both. Siv only knows if the answer of the telephone was 200.",
      "For the thermometer, remember the last number of each cabinet, and since when it is the same. And whatever goes wrong while the alarm looks: it must look again a minute later. If you use setInterval, one look can begin before the last one has ended, and then there are two calls.",
    ],
    async check(all) { const wrong = await telephone(all); return wrong.length ? { wrong } : { right: "The telephone rang when it had to, and not once more. Siv: \"I have been woken up for a good reason. I had forgotten how that feels.\"" }; },
  },
  {
    id: "sturdy", title: "Whoever asks",
    message: `Friday, 02:00.

NOX: The doors are closed. But we have closed only the doors that we know.

KNUT: A freezer does what it is told. That is what is so good about it.

SIV: I have a dog who does what he is told. If I told him to eat the sofa, he would look at me.

NOX: And there is something else. Yesterday, the centre was away for a minute, and at the same moment the power came back in Nes. What did the freezers in Nes do?

KNUT: They waited for the centre.

SIV: They WAITED?`,
    expressions: {
      "NOX: The doors are closed": "worried",
      "KNUT: A freezer": "proud",
      "SIV: I have a dog": "proud",
      "KNUT: They waited": "worried",
      "SIV: They WAITED?": "shocked",
    },
    goal: `controller.mjs must not do everything that it is told, no matter who asks: somebody with the right key, the timetable, or the centre itself.

Frozen food may be set from -25 to -18, and chilled food from 0 to 5, both ends included. Everything else is refused: the cabinet stays as it was, and goes on cooling. Whoever asks over the network gets an error (400). The timetable and the centre's settings have nobody to tell, so there the cabinet alone shows it. Nothing is defrosted more often than every ten minutes, whatever the timetable says.

A shop must also cool when it starts and the centre is not there: with the numbers from cabinets.json, and it answers at its port 8000. It asks the centre again at least every ten minutes (ten seconds for us) until it answers, and then takes from it what makes sense.

We try it in a shop of our own, with your controller.mjs. Then there is a power cut, somebody comes with Siv's key, and everything from the first task must still be right.`,
    hints: [
      "There are three places in controller.mjs where somebody else decides about  set : the request, the timetable, and the settings of the centre at the start. One function for all three is easier to get right than three.",
      "Defrosting is not a setting, so a limit for settings does not see it. Remember for each cabinet when it was defrosted last.",
      "What happens if  change  throws an error in the middle of  setInterval ? Nobody catches it there, and then the whole controller is gone. A freezer that is so shocked that it stops working is not better than one at fifty degrees.",
      "The loop at the top waits for the centre, and everything after it waits, too. Put it into an async function, and call it without  await.",
      "The centre may send nothing at all for a cabinet, or a text. Look at each one by itself: if one is nonsense, the others can still be right.",
    ],
    async check(all) { const wrong = await night2(all); return wrong.length ? { wrong } : { right: "Somebody has asked for fifty degrees, politely, and with the right key. The freezer has looked at them." }; },
  },
];

export const end = `Friday, 07:00.

SIV: Fresh fish. Cold fish. Good morning!

KNUT: I have written the factory about it. They say that everything is as described on page 212.

NOX: What is on page 212?

KNUT: "Please change the key."

MOTH: Blue, blue, blue. And one that is not a lamp. That is the sea.

What happened: somebody used the ways that were made for repairs, and that nobody had closed. No clever trick was needed. And they had left something behind, so that setting everything back in the morning looked like a repair, and was none.

Something like this has really happened, in the autumn of 2026: in France, and then in Sweden and other countries, freezers in many supermarkets got warm in the middle of the night, some of them up to fifty degrees, it was reported, and a lot of food had to be thrown away. In France, they are said to have been told to defrost, and one shop in Sweden wrote that its freezers had been set to fifty. The shops here, the people and the ways in are invented.

To take with you: before you clean up, look at every way that was used, or you will do it again tomorrow. After an attack, neither "all is fine" nor "throw it all away" is an answer: decide by what was measured, and when you do not know, say so. An alarm must not ask the one that it watches what is normal, and its silence is only good news if it would also ring when it knows nothing. And a machine that can do harm needs limits of its own, close to the thing itself. It must keep them against everybody, also against its own boss, and do its work when the boss is away.`;
export const endExpressions = {
  "NOX: What is on page": "worried",
  "SIV: Fresh fish": "happy",
  "KNUT: I have written": "worried",
  "MOTH: Blue, blue": "happy",
};
