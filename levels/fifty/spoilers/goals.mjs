// SPOILERS. The story, the hints and the checks of level fifty. Play it first.
import fs from "node:fs";
import path from "node:path";
import { SHOPS, cabinets, lastNight, night } from "./world.mjs";
export { make } from "./world.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms)), quote = text => `'${String(text).replaceAll("'", "'\\''")}'`, CENTRE = "http://127.0.0.1:8070";
const json = text => { try { return JSON.parse(text); } catch { return undefined; } }, file = (dir, name) => { try { return json(fs.readFileSync(path.join(dir, name), "utf8")); } catch { return undefined; } };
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
  let seen; for (let quiet = 0, most = 0; ;) {
    await sleep(1500); seen = await look(vm); const n = asleep(seen).length ? -1 : passed(seen.now);
    const changed = asleep(seen).length ? [] : unusual(all, seen.now); if (changed.length) return few(changed.map(text => `Nobody has done anything, and yet: ${text}`));
    if (n >= 21) break; if (n > most) { most = n; quiet = 0; } else if (++quiet > 20) return asleep(seen).length ? asleep(seen) : ["In one of the shops, time stands still. It does not cool any more."];
  }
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

// A controller of the player's, in a shop that does not exist: without a centre, with a timetable and a centre that want nonsense
const TEST = "still-up-test";
async function sturdy({ vm, dir, seed, tell }) {
  const own = file(dir, "shops/vik.json"), key = file(dir, "keys.json")?.shops, all = cabinets(seed).filter(c => c.id.startsWith("vik-")); if (!own || !key) return ["keys.json or shops/vik.json cannot be read."];
  const clean = `docker rm -f ${TEST}-shop ${TEST}-centre >/dev/null 2>&1; docker network rm ${TEST} >/dev/null 2>&1; rm -rf /tmp/${TEST}`, say = text => `In a shop that we have built for a test: ${text}`;
  try {
    tell?.("A shop starts, and the centre is not there");
    const nonsense = { ...own, timetable: [...own.timetable ?? [], { every: 3, what: "set", cabinets: "all", to: 50 }] };
    await vm.mustExec(`${clean}; cp -r /mnt/host /tmp/${TEST} && cat > /tmp/${TEST}/shops/vik.json && docker network create ${TEST} >/dev/null && docker run -d --init --name ${TEST}-shop --network ${TEST} --tmpfs /data -e SHOP=vik -v /tmp/${TEST}:/fjell:ro node:24-alpine node /fjell/controller.mjs >/dev/null`, { input: JSON.stringify(nonsense) });
    const host = (await vm.exec(`docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' ${TEST}-shop`)).out.trim(), url = `http://${host || "127.0.0.1"}:8000`;
    const see = async () => { const list = json((await vm.exec(`curl -s -m 5 ${url}/cabinets`)).out); return Array.isArray(list) ? Object.fromEntries(list.map(c => [c.id, c])) : undefined; };
    const runs = async () => (await vm.exec(`docker inspect -f "{{.State.Running}}" ${TEST}-shop`)).out.trim() === "true", minutes = now => now?.[all[0].id]?.minutes ?? -1, until = async good => { for (let quiet = 0, most = -1; ;) { const now = await see(); if (now && good(now)) return now; if (minutes(now) > most) { most = minutes(now); quiet = 0; } else if (++quiet > 25) return undefined; if (most > 60 || !now && !await runs()) return undefined; await sleep(1000); } };
    if (!await until(now => minutes(now) >= 0)) return [say("the centre is away, and so the shop does not cool at all.")];
    const later = await until(now => minutes(now) >= 7); if (!later) return [say("somebody has written into its timetable that everything is to be set to 50. Since then it does not answer any more, and nothing is cooled.")];
    let wrong = unusual(all, later); if (wrong.length) return [say("the centre is away, and somebody has written into its timetable that everything is to be set to 50."), ...few(wrong)];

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
  tell?.("A power cut"); await vm.exec("docker rm -f -v centre shop-vik shop-hamre shop-nes >/dev/null 2>&1; sh system.sh");
  if (!await ready(vm)) return ["After a power cut and  sh system.sh, not everything answers again."];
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

SIV, who runs the shops: Last night, somebody has set my freezers to fifty degrees. Plus fifty! I found it out at six, from the smell.

KNUT, who repairs the freezers: I thought that something was broken. I have set them all back, and they were fine. They are very good freezers.

NOX, on call every night: It is happening again. Right now.

SIV: Then pull the plug!

KNUT: Then they are warm as well.

MOTH, very quietly: The lamps are red. I don't like the red ones.`,
    expressions: { "NOX, on call every night": "shocked" },
    goal: `Stop it, and do not stop the shops. All cabinets must be set again as in cabinets.json, and stay like that. Whoever did it must not be able to do it again, in any of the three shops.

What must go on: Nox, Siv and Knut can still set everything by way of the centre, also from home, and the freezers still defrost, as often as before.

The centre is at  curl http://127.0.0.1:8070/  and has all cabinets.  curl -X PUT -H 'x-key: KEY' -d '{"set":-20}' http://127.0.0.1:8070/cabinets/vik-1  sets one, and Nox lends you a key: it is in keys.json. After a change to the files:  sh system.sh. In this world, a minute in the shops takes a second. The cabinets are empty tonight, so nothing gets lost while you think.`,
    hints: [
      "Everybody who sets something is written down:  docker logs shop-vik , and the same for the others and for the centre. Not all of them came the same way.",
      "Is there somebody in keys.json whom nobody has mentioned? Can a shop be reached without going through the centre:  docker ps  shows the open ports? And is there somebody who never has to come in, as they have left something behind? Compare the three files in shops/.",
      "There are two ways in, of these three: a key from the factory that everybody can guess, a shop with \"remote\": \"open\" and a port of its own, and a line in a timetable. Close them, run  sh system.sh,  and only then set the cabinets right.",
      "The centre remembers what was set last, also after a restart. So set each one of them by way of the centre, for example in a loop, with the numbers from cabinets.json. Leave the lines with \"defrost\" where they are.",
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
    expressions: { "NOX: We could": "worried" },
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
    id: "sturdy", title: "Whoever asks",
    message: `Friday, 02:00.

NOX: The doors are closed. But we have closed only the doors that we know.

KNUT: A freezer does what it is told. That is what is so good about it.

SIV: I have a dog who does what he is told. If I told him to eat the sofa, he would look at me.

NOX: And there is something else. Yesterday, the centre was away for a minute, and at the same moment the power came back in Nes. What did the freezers in Nes do?

KNUT: They waited for the centre.

SIV: They WAITED?`,
    expressions: { "NOX: The doors are closed": "worried" },
    goal: `controller.mjs must not do everything that it is told, no matter who asks: somebody with the right key, the timetable, or the centre itself.

Frozen food may be set from -25 to -18, and chilled food from 0 to 5, both ends included. Everything else is refused: an error for whoever asks (400), and the cabinet stays as it was, and goes on cooling.

A shop must also cool when it starts and the centre is not there: with the numbers from cabinets.json, and it answers at its port 8000. It asks the centre again at least every ten minutes (ten seconds for us) until it answers, and then takes from it what makes sense.

We try it in a shop of our own, with your controller.mjs. Then there is a power cut, somebody comes with Siv's key, and everything from the first task must still be right.`,
    hints: [
      "There are three places in controller.mjs where somebody else decides about  set : the request, the timetable, and the settings of the centre at the start. One function for all three is easier to get right than three.",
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

Something like this has really happened, in the autumn of 2026: in France, and then in Sweden and other countries, freezers in supermarkets were suddenly set to fifty degrees in the middle of the night, and a lot of food had to be thrown away. The shops here, the people and the ways in are invented.

To take with you: before you clean up, look at every way that was used, or you will do it again tomorrow. After an attack, neither "all is fine" nor "throw it all away" is an answer: decide by what was measured, and when you do not know, say so. And a machine that can do harm needs limits of its own, close to the thing itself. It must keep them against everybody, also against its own boss, and do its work when the boss is away.`;
export const endExpressions = { "NOX: What is on page": "worried" };
