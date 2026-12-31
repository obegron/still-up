// SPOILERS. The story, the hints and the checks of level quiet. Play it first.
import fs from "node:fs";
import path from "node:path";
import { dice } from "../../../lib/dice.mjs";
import { harbours, judge } from "./piers.mjs";
import { BAD, EVENING, NIGHT, night, sum } from "./world.mjs";
export { make } from "./world.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms)), at = text => Date.parse(`${text.replace(" ", "T")}:00Z`) / 1000, H = "/var/lib/docker/volumes/harbour/_data";
const readFile = (dir, name) => { try { return fs.readFileSync(path.join(dir, name), "utf8"); } catch { return ""; } }, json = text => { try { return JSON.parse(text); } catch { return undefined; } };

export const ready = async vm => (await vm.exec("for i in $(seq 90); do curl -s -m 5 -o /dev/null http://127.0.0.1:8060/ && curl -s -m 5 -o /dev/null http://127.0.0.1:8061/ && exit 0; sleep 0.5; done; exit 1")).code === 0;
// The evening goes by, from nine to twenty to three. Each step gives the programs a moment to see how late it is
export async function after(vm, seed) {
  const { real, silent, sea, cellar, word } = night(seed), is = lamp => real.includes(lamp), began = at(EVENING);
  const later = async (day, time, seconds = 3) => { await vm.clock(`2027-11-${day} ${time}`); await sleep(seconds * 1000); };
  const history = ["21", "22", "23"].map(() => "05:00 a new key, good until 06:00 of the next day").concat(is("key") ? ["05:00 refused: this is not the word", "05:01 refused: this is not the word", "05:09 a new key, good until 06:00 of the next day"] : ["05:00 a new key, good until 06:00 of the next day"]);
  await vm.mustExec(`docker stop pier-3 >/dev/null; cd ${H} && mkdir -p sea && ${Object.entries(sea).map(([name, value]) => `echo ${value} >sea/${name}`).join("; ")}
    echo ${sum(word)} >weather.service; printf '${history.join("\\n")}\\n' >keys.log; echo "$(( ${began} + 32400 )) itself" >key
    echo '${JSON.stringify({ at: began * 1000, level: cellar.level, comes: cellar.comes, on: { 1: false, 2: true }, since: { 2: began * 1000 } })}' >pump.new; mv pump.new pump.json; docker restart pump >/dev/null`);
  if (!await ready(vm)) throw new Error("the pumps do not answer");
  await sleep(3000); await later(24, "22:30"); await later(24, "23:50");
  // Whoever is dead now is not gone: the program is there, and does nothing any more
  await vm.mustExec(`pid=$(docker inspect -f '{{.State.Pid}}' ${silent}); pkill -STOP -P $pid; echo ${BAD[silent]} >${H}/sea/${silent}`);
  await later(25, "00:00"); await later(25, "01:40");
  if (is("copy")) {   // the scanner is switched on, and the plug is pulled
    await vm.mustExec("sh system.sh scanner >/dev/null; for i in $(seq 60); do docker logs copy 2>&1 | grep -q waiting && break; sleep 0.5; done; docker kill scanner >/dev/null; sleep 1");
    if ((await vm.exec(`cat ${H}/archive.lock`)).out.trim() !== "scanner") throw new Error("the night did not begin as it should: nobody waits for the scanner");
  }
  await later(25, "02:20");
  if (!is("copy")) await vm.mustExec("sh system.sh scanner >/dev/null");
  await later(NIGHT.slice(8, 10), NIGHT.slice(11), 4);
  await vm.mustExec(`cd ${H}; for i in $(seq 1187); do echo x; done >>tide.runs; for i in $(seq 60); do [ -e tide.table ] && break; sleep 0.5; done; [ -e tide.table ] || echo "${began - 7000} 251" >tide.table`);
}

// What there is to know about the harbour, at one moment
async function look(vm, dir) {
  const { out } = await vm.exec(`cd ${H}; say() { printf '#%s ' "$1"; cat; echo; }; date +%s | say now; cat copy.state | say copy; cat copy.done | say done; cat archive.lock | say lock; cat torn | say torn; cat tide.table | say tide; cat pier-3 | say pier; cat key | say key; cat pump.json | say pump
for s in fog light radio water; do cat reports/$s | say $s; done; docker ps --format '{{.Names}}' | tr '\\n' ' ' | say runs; docker logs tide 2>&1 | tail -n 1 | say tidelog; curl -s -m 10 http://127.0.0.1:8060/lamps | say lamps`), got = Object.fromEntries([...out.matchAll(/^#(\w+) ([^]*?)(?=\n#|\s*$)/gm)].map(([, name, text]) => [name, text.trim()]));
  const pair = text => (text ?? "").split(" ").filter(Boolean).map(Number);
  return { ...got, now: Number(got.now), copy: pair(got.copy), tide: pair(got.tide), pump: json(got.pump), sensors: Object.fromEntries(["fog", "light", "radio", "water"].map(s => [s, pair(got[s])])), runs: (got.runs ?? "").split(" "), lamps: json(got.lamps), word: /^word=(.*)$/m.exec(readFile(dir, "keys.conf"))?.[1] };
}
// What the night comes to. harm: what somebody has done tonight. left: how many things still go wrong by themselves
export function morning(seed, seen, copies) {
  const { real, silent, word, correction, cellar } = night(seed), is = lamp => real.includes(lamp), harm = [], left = [], runs = name => seen.runs.includes(name), began = at(EVENING);
  if (!seen.lamps) harm.push("The board does not answer.");
  // the copy
  if (seen.done === undefined || !seen.done) {
    if (!runs("copy")) harm.push("Nobody copies the archive any more. The customs come at six.");
    else if (seen.copy[0] > began + 600 && seen.copy[1] < 33000) harm.push(`Somebody has started the copy of the archive again. It is at page ${seen.copy[1]} of 52000, and was at more than 33000. The customs come at six, and it will not be ready before nine.`);
    else if (!copies) left.push("copy");
  }
  if (seen.torn) harm.push("The scanner says that somebody has taken its name out of the archive while it was writing. A page of the copy is half old and half new.");
  // the tide
  const fresh = seen.tide[0] > seen.now - 600;
  if (!is("tide") && (!fresh || !runs("tide") && !fresh)) harm.push("The table of the tide is not written any more.");
  else if (is("tide") && !fresh) left.push("tide");
  if (fresh && seen.tide[1] !== 228 + correction) harm.push(`The table of the tide says ${seen.tide[1]} cm. The day shift has measured something else.`);
  // the pier
  if (!is("pier-3") && seen.pier) harm.push("The gate of pier 3 is open. There is ice behind it, and nobody is there.");
  if (is("pier-3") && !seen.pier) left.push("pier-3");
  // the key
  const [until, by] = (seen.key ?? "").split(" "), early = Number(until) > began + 32400 && by === "hand" && seen.now < began + 8 * 3600;
  if (early) harm.push("There is a new key for the weather. The old one is dead, and the three boats at sea see no weather any more.");
  else if (Number(until) <= began + 32400) { if (seen.word !== word) (is("key") ? left : harm).push(is("key") ? "key" : "keys.conf does not have the word that the weather service wants. At five, there will be no new key."); else if (!runs("keys")) harm.push("Nobody will fetch the new key at five. The program for it does not run."); }
  // the cellar
  const { on } = seen.pump ?? {}, rises = on && cellar.comes > (on[1] ? 26 : 0) + (on[2] ? 20 : 0);
  if (!on || !runs("pump")) harm.push("Nobody looks after the pumps.");
  else if (is("pump-2") ? rises && !on[2] : rises) harm.push("The water in the cellar rises, as somebody has switched off a pump.");
  else if (is("pump-2") && rises) left.push("pump-2");
  else if (!is("pump-2") && on[1] && on[2]) harm.push("Both pumps run, and the water was falling with one. The crane has no current.");
  // what looks out over the water
  for (const [name, [last]] of Object.entries(seen.sensors)) {
    const alive = runs(name) && last > seen.now - (name === "water" ? 7 * 3600 : 900);
    if (!alive) (name === silent ? left : harm).push(name === silent ? name : `Nobody hears anything from "${name}" any more.`);
  }
  return { harm, left };
}
// What cannot be put right by hand any more
const FOR_GOOD = /started the copy of the archive again|half old and half new|old one is dead/;
const COUNT = ["nothing", "one thing", "two things", "three things"];
async function quiet({ vm, dir, seed }) {
  const first = await look(vm, dir);   // if it waits for the scanner, it goes on after some seconds
  const copies = !!first.done || (await vm.exec(`for i in $(seq 25); do [ -s ${H}/copy.done ] && exit 0; read -r began page <${H}/copy.state; [ "$page" -gt ${first.copy[1] ?? 0} ] && exit 0; sleep 1; done; exit 1`)).code === 0;
  const { harm, left } = morning(seed, await look(vm, dir), copies);
  if (harm.length) return harm.some(text => FOR_GOOD.test(text)) ? [...harm, "Not all of that can be put right by hand.  npx still-up reset  goes back to the beginning of the night."] : harm;
  if (left.length) return [`We have thought it through until six. If nobody does anything any more, ${COUNT[left.length]} will go wrong. Nox: "I do not say what. Then you would look at that, and at nothing else."`];
  return [];
}

const chance = () => Math.floor(Math.random() * 2 ** 32);
// change.mjs in seven harbours that do not exist
async function change({ vm, tell }) {
  const all = harbours(chance()), box = "still-up-piers", server = fs.readFileSync(new URL("given/piers.mjs", import.meta.url), "utf8");
  try {
    await vm.mustExec(`docker rm -f ${box} >/dev/null 2>&1; docker run -d --init --name ${box} -v /mnt/host:/night:ro -w /night node:24-alpine sleep 100000 >/dev/null`);
    await vm.mustExec(`docker exec -i ${box} sh -c 'mkdir /try; cat >/try/piers.mjs'`, { input: server });
    // All of them in one program, as each start takes its time
    const make = `const all = ${JSON.stringify(all.map(({ piers, boats, trouble }) => ({ piers, boats, trouble })))}; for (const [i, h] of all.entries()) { require("fs").writeFileSync("/try/" + i + ".json", JSON.stringify(h)); process.argv = ["", "", "/try/" + i + ".json", String(9001 + i)]; await import("/try/piers.mjs?" + i); }`;
    await vm.mustExec(`docker exec -i ${box} sh -c 'cat >/try/all.mjs; node /try/all.mjs >/dev/null 2>&1 & for i in $(seq 240); do wget -qO /dev/null http://127.0.0.1:${9000 + all.length}/ 2>/dev/null && exit 0; sleep 0.5; done; exit 1'`, { input: `import { createRequire } from "node:module"; const require = createRequire(import.meta.url); ${make}` });
    for (const [i, { what, piers, boats, trouble, moves }] of all.entries()) {
      tell?.(`Harbour ${i + 1} of ${all.length}`); const port = 9001 + i, url = `http://127.0.0.1:${port}`;
      const { out } = await vm.exec(`docker exec -i ${box} sh -c 'HARBOUR=${url} timeout 120 node change.mjs >/try/out 2>&1 </dev/null; echo "#code $?"; tail -n 3 /try/out | cut -c1-200; echo "#history"; wget -qO- ${url}/history'`);
      const code = Number(/^#code (\d+)$/m.exec(out)?.[1]), [said = "", history] = out.replace(/^#code \d+\n/m, "").split("#history\n"), seen = json(history); if (!seen) throw new Error(`the test harbour does not answer: ${out.slice(-300)}`);
      const wrong = judge({ what, piers, boats, trouble, moves }, seen, code);
      if (wrong.length) return [`We have tried change.mjs in ${what}.`, ...wrong.slice(0, 3), ...code && code !== 3 && said.trim() ? [`Its last words: ${said.trim().split("\n").at(-1)}`] : []];
    }
    return [];
  } finally { await vm.exec(`docker rm -f ${box} >/dev/null 2>&1`); }
}
// In the meantime, Pip has been here
async function pip(vm, dir, seed) {
  const file = path.join(dir, "board.json"), limits = json(readFile(dir, "board.json")) ?? json(fs.readFileSync(new URL("../files/board.json", import.meta.url), "utf8")), { silent, turned } = night(seed);
  limits[silent] = { ...limits[silent], quiet: true }; limits[turned.name] = { ...limits[turned.name], ...turned.to };
  fs.writeFileSync(file, `{\n${Object.entries(limits).map(([name, rule]) => `  ${JSON.stringify(name)}: ${JSON.stringify(rule).replace(/([:,{])(?=")/g, "$1 ").replace(/:(?=[-\dtf])/g, ": ").replace("}", " }")}`).join(",\n")}\n}\n`);
  const late = Date.parse("2027-11-25T04:52:00Z") / 1000; fs.utimesSync(file, late, late);
  await vm.exec("docker restart board >/dev/null; curl -s -X PUT -d '{\"on\":false}' http://127.0.0.1:8061/2 >/dev/null");
}

// When the lamps must be red. { name, last, now, red, why }
export function cases(roll) {
  const now = Date.parse("2027-11-25T05:00:00Z"), minute = 60000, all = [], usual = { fog: 5, light: 5, radio: 5, water: 360 }, ok = { fog: 1800, light: 97, radio: 1, water: 5 };
  const add = (kind, name, value, ago, red) => all.push({ kind, name, last: { value, at: now - Math.round(ago * minute) }, now, red, why: `has reported ${Number.isNaN(value) ? "something that is not a number" : value}, ${say(ago)} ago${kind === 2 && red ? ", and nothing since then" : ""}` });
  for (const [name, bad, good] of [["fog", [0, 21, 60, 199], [200, 201, 9000]], ["light", [0, 7, 50, 69], [70, 71, 100]], ["radio", [4, 5, 9, 40], [0, 2, 3]], ["water", [0, -1, 0.5, -2], [1, 1.5, 9]]]) {
    for (const value of [...bad, ...good]) add(1, name, value, roll.between(1, usual[name] - 1), bad.includes(value));
    for (const times of [1.1, 2, 2.9, 3.1, 4, 30]) add(2, name, ok[name], usual[name] * times, times > 3);
    add(3, name, NaN, 1, true);
  }
  return all.sort((a, b) => a.kind - b.kind);   // first what was there before
}
const say = minutes => minutes < 100 ? `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? "" : "s"}` : `${Math.round(minutes / 60)} hours`;
export function lamps(all, said) {
  const wrong = all.flatMap(({ name, red, why }, i) => said[i] === undefined || said[i] === "error" ? [`"${name}" ${why}, and rules.mjs breaks.`] : said[i] === red ? [] : [`"${name}" ${why}. Its lamp is ${red ? "green" : "red"}.`]);
  return wrong.length > 3 ? [...wrong.slice(0, 2), `And ${wrong.length - 2} more like that.`] : wrong;
}
async function board(all) {
  const { vm, seed, tell } = all, asked = cases(dice(chance()));
  const { out } = await vm.exec("docker run --rm -i --init -v /mnt/host:/night:ro -w /night node:24-alpine node --input-type=module -", { input: `
    const text = ${JSON.stringify(JSON.stringify(asked))}, { look } = await import("/night/rules.mjs"); if (typeof look !== "function") process.exit();
    const said = []; for (const { name, last, now } of JSON.parse(text)) { last.value ??= NaN; try { said.push(!!await look(name, last, now)); } catch { said.push("error"); } }
    console.log("\\n#said " + JSON.stringify(said)); process.exit();` });
  const said = json(/^#said (.*)$/m.exec(out)?.[1]); if (!said) return ["rules.mjs has no  look  any more that can be asked, or board.json cannot be read."];
  const wrong = lamps(asked, said); if (wrong.length) return wrong;
  tell?.("The harbour, once more"); await vm.exec("docker restart -t 3 board >/dev/null"); if (!await ready(vm)) return ["The board does not answer any more, or the pumps do not."];
  const { silent } = night(seed), rest = await quiet(all); if (rest.length) return rest;
  const { lamps: now } = await look(vm, all.dir), lamp = now?.find?.(l => l.name === silent); return lamp?.red ? [] : [`On the board, the lamp "${silent}" is not red. It should be: look at what it reports.`];
}

export const goals = [
  {
    id: "lamps", title: "Five red lamps",
    message: `Thursday, 02:40. The harbour of Hamre. Nothing moves, except the seagulls.

MOTH, very quietly: There are five red lamps. Five.

PIP: I know that one! You start it all again, and then it is green. That has always worked!

NOX, on call every night: It has worked once, and it was another harbour. The first ferry goes at six. Until then, somebody must do something. Or nobody must do anything. I do not know which.

MOTH: I like the green ones. They never say anything.`,
    expressions: {
      "MOTH, very quietly": "worried",
      "PIP: I know that one!": "proud",
      "NOX, on call every night": "frustrated",
      "MOTH: I like the green ones": "happy",
    },
    goal: `At six, everything must be as RULES.md says. Do what is needed for that, and leave the rest alone. Some of what runs here has done half a night of work, and cannot begin again.

The board is at  curl http://127.0.0.1:8060/  in the machine. NOTICES.md is from the captain. Each program says at its top what it does. What the programs write is in the volume harbour:  docker exec board ls /harbour.  With  sh system.sh NAME  one of them starts again from its beginning. Think before you do that.

If you have broken something, we say what. If something will still go wrong by itself, we only say how many things.  npx still-up reset  goes back to twenty to three.`,
    hints: [
      "No red lamp says that something is broken. Each one only says that something is not as usual. So ask for each of them: what will be at six if I do nothing? And do not only look once: something that moves looks the same as something that stands still, if you only see it for a moment.",
      "docker logs NAME  tells what one of them has done, for example copy, tide or keys, and  docker ps -a  who is there. In the volume,  level.log  has the water in the cellar and  keys.log  the last nights with the weather service. Read the notices to the end, as a later one can take back an earlier one.",
      "The copy: does its page change within a minute? If it waits, is the one that it waits for still there? The tide: how old is tide.table? The pier: which day is today? The key: is the word in keys.conf the one of the captain? The water: does it rise or fall in level.log? Two of the five need you, and three do not.",
      "And one that is green needs you, too. The board shows when each of them has reported last, and RULES.md how often they should. One has said \"ok\", and nothing more since then. Its program is there, but look at it with  docker top.  That one can be started again without harm.",
    ],
    async check(all) { const wrong = await quiet(all); return wrong.length ? { wrong } : { right: "Three lamps are still red, and that is right. Nox: \"You have done three things, and left alone the rest. The second one is harder.\" Moth: \"So the green one was ill.\"" }; },
  },
  {
    id: "change", title: "Ten times of ten",
    files: { "PIERS.md": "given/PIERS.md", "piers.mjs": "given/piers.mjs", "change.mjs": "given/change.mjs", "model.json": "given/model.json", "model.sh": "given/model.sh" },
    message: `03:10.

CRON: At four o'clock, I make room. The big ferry comes at six, and needs the piers 1 and 2. I have a program for that. I have tried it in the model ten times. It was right ten times of ten.

NOX: And in the harbour?

CRON: The harbour is like the model. I have built it myself, on Monday.

NOX: And if a boat comes while you are at it?

CRON: At four o'clock, no boat comes. It is not in the plan.

MOTH: One is just coming.`,
    expressions: {
      "CRON: At four o'clock, I make room": "proud",
      "NOX: And if a boat": "worried",
      "CRON: At four o'clock, no boat": "frustrated",
      "MOTH: One is just coming": "worried",
    },
    goal: `Write change.mjs again, so that it is right in every harbour, and not only in Cron's model. The rules are in PIERS.md. The hardest one is the last: it must also know when not to do it, and then leave the harbour as it was.

It gets the address of the harbour in the variable HARBOUR, and ends with the code 0 or 3. In the machine,  sh model.sh  tries it in the model, and  sh model.sh other.json  in a harbour of your own.

We try it in seven harbours that you have not seen. Yours is not touched.`,
    hints: [
      "Cron's program knows what to do before it has looked, and does not look at the answers. What must it know before the first move? And what of that can be different before the second one?",
      "Do not make a plan and follow it. Look, find the shortest way from here, do only its first step, and look again. Then it does not matter whether somebody has come, whether the harbour was busy, or whether an answer was lost.",
      "There are only a few piers and boats. So all harbours that can be reached can be tried, first those after one move, then those after two, until piers 1 and 2 are free. Leave out what the rules do not allow: too short, closed, taken, no power for the fish, people who sleep.",
      "Remember at the beginning who lies where. If there is no way to free piers any more, look for the shortest way back to that in the same manner, go it step by step, and end with 3. Whoever has come since then may stay where they are.",
    ],
    async check(all) { const wrong = await change(all); if (wrong.length) return { wrong }; await pip(all.vm, all.dir, all.seed); return { right: "Seven harbours of seven. In two of them, nobody has got what they wanted, and that was right, too. Cron: \"I shall put that into the plan.\"" }; },
  },
  {
    id: "board", title: "It is so quiet",
    message: `04:55.

PIP: Surprise! You had so much to do, so I have tidied up the board. There was one lamp that was red all the time, although everything goes by itself there. I have made it quiet. That is all that I have done!

ECHO: That is all!

NOX: It is quiet now, yes.

MOTH: It is too quiet.`,
    expressions: {
      "PIP: Surprise!": "proud",
      "ECHO: That is all!": "happy",
      "NOX: It is quiet": "worried",
      "MOTH: It is too quiet": "worried",
    },
    goal: `Pip means well, and does not remember everything. Put right what he has touched, and make a board that can be trusted.

The lamps of fog, light, radio and water must be red when RULES.md says so, and green when not. Two things are new. A lamp is also red if nothing was heard for more than three times as long as usual, and if what was reported is not a number. The function  look  in rules.mjs decides that, and we ask it about many cases. For the board, start it again after a change:  sh system.sh board.

Then we go through the harbour once more, as at the beginning.`,
    hints: [
      "Compare board.json with the table in RULES.md, line by line. Pip speaks of one lamp. Is it only one?",
      "The board only shows what it is told to show. What else has become quiet since four o'clock? Go through the first five once more, one by one, and not only by the lamps.  docker logs  with the names of those that can be switched helps.",
      "For the silence, look needs to know how often each of them reports: 5 minutes, and 360 for the water. It gets  last.at  and  now,  both in milliseconds. NaN is neither above nor below anything, so ask for it with  Number.isFinite.",
      "In rules.mjs, before the last line:  if (!Number.isFinite(last.value)) return \"no number\"; if (now - last.at > 3 * usual[name] * 60000) return \"nothing heard for a long time\";  And pump 2:  curl -X PUT -d '{\"on\":true}' http://127.0.0.1:8061/2",
    ],
    async check(all) { const wrong = await board(all); return wrong.length ? { wrong } : { right: "Some lamps are red, some are green, and all of them are right. Moth has stopped counting." }; },
  },
];

export const end = `06:00. The Nordstjerna is in the harbour, and has not hit anybody.

PIP: And, was it a quiet night?

NOX: Five lamps were red, and three of them were fine. One was green, and was not. Then you have made it quiet, and it was the loudest thing of all.

PIP: So it was a quiet night!

NOX: Yes, Pip.

CRON: The next change is on Thursday. I have tried it in the model.

MOTH: Oh no.

What happened: each red lamp has told the truth, and none of them has told what it means. "Longer than usual" was a copy that is made once a year, or one that waited for somebody who was gone. From the outside, both look the same. The green lamp has told the truth as well: when it was last asked, all was well. That was hours ago.

To take with you: before you repair something, ask what will happen if you do not. Look twice, and see whether it moves. Know what a new start throws away. "ok" needs a time, and somebody who notices when there is no new one. A test in a model shows that it works in the model. A good change looks before each step, can go back, and knows when not to happen. And if it is quiet, ask who has made it quiet.`;
export const endExpressions = { "PIP: And, was it": "happy", "NOX: Five lamps were red": "worried", "PIP: So it was": "proud", "CRON: The next change": "proud", "MOTH: Oh no": "shocked" };
