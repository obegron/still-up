// SPOILERS for level handover
import fs from "node:fs";
import { lastNight, tonight } from "../levels/handover/spoilers/world.mjs";
import { failed } from "./player.mjs";

const good = name => fs.readFileSync(new URL(`../levels/handover/spoilers/good/${name}`, import.meta.url), "utf8"), R = "docker exec queue redis-cli";
const night = fault => { for (let seed = 1 + Math.floor(Math.random() * 1e6); ; seed++) if (tonight(seed).fault === fault) return seed; };
async function begin(p, fault) { const seed = night(fault); p.env.STILL_UP_SEED = String(seed); console.log(`     handover: night ${seed}, ${fault}`); await p.expect("start", ["start", "handover", "--dir", p.dir], 0, /^(?![^]*Not everything answers)[^]*1 of 3: Sorry, we are closed/); return seed; }
const said = seed => lastNight(seed).truth.map((is, i) => `${i + 1} ${is}\n`).join("");
// All that the shell can do: first those that nobody can read, wherever they wait, and then the stove
const SHELL = `docker stop kitchen-1 kitchen-2 >/dev/null; ${R} DEL stove >/dev/null
${R} LRANGE orders 0 -1 | grep -vE '"many":[1-9][0-9]*}$' | while IFS= read -r o; do printf '%s' "$o" | docker exec -i queue redis-cli -x RPUSH aside; printf '%s' "$o" | docker exec -i queue redis-cli -x LREM orders 1; done
docker start kitchen-1 kitchen-2 >/dev/null
`;

export async function right(p) {   // as the hints say
  const seed = await begin(p, "paper"); await p.expect("nothing done", ["check"], 1, /34 orders still wait|3\d orders still wait/);
  for (let i = 0; i < 40; i++) {   // one after the other, by hand
    const first = (await p.sh(`${R} LINDEX orders 0`)).out.trim(); if (!first) break;
    if (!/"many":[1-9]\d*}$/.test(first)) await p.sh(`${R} LMOVE orders aside LEFT RIGHT`); else await new Promise(done => setTimeout(done, 1000));
  }
  await p.expect("open", ["check"], 0, /Thirty-six of thirty-six.*2 of 3/);
  await p.expect("no file", ["check"], 1, /no file checked\.txt/);
  p.write("checked.txt", "1 true\n2 false\n"); await p.expect("not all", ["check"], 1, /nothing about the sentences 3, 4, 5, 6, 7, 8/);
  p.write("checked.txt", "12345678".split("").map(n => `${n} true\n`).join("")); await p.expect("all of it believed", ["check"], 1, /More than one sentence is not/);
  p.write("checked.txt", said(seed)); await p.expect("facts", ["check"], 0, /All eight.*3 of 3/);
  await p.expect("no runbook", ["check"], 1, /no file runbook\.sh/);
  p.write("kitchen.mjs", good("kitchen.mjs")); p.write("runbook.sh", good("runbook.sh")); await p.sh("sh system.sh");
  await p.expect("echo", ["check"], 0, /Night 5 of 5.*did not matter!.*Level solved.*8 checks, no hints.*start handover \(night \d+\)/); await p.expect("the result again", ["result"], 0, /"Everything is under control" is solved.*8 checks/);
}
export async function other(p) {   // the power cut first, and all of the runbook in the shell
  const seed = await begin(p, "stove"); await p.expect("nothing done", ["check"], 1, /36 orders still wait/);
  await p.sh(`${R} DEL stove`); await p.expect("open", ["check"], 0, /2 of 3/);
  p.write("checked.txt", said(seed).replaceAll(" ", ". ").replaceAll("true", "True")); await p.expect("facts", ["check"], 0, /3 of 3/);
  p.write("runbook.sh", SHELL); await p.expect("echo", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // what Pip did, and what is only right in some nights
  const seed = await begin(p, "stove");
  await p.sh(`${R} DEL orders`); await p.expect("the advice of Pip", ["check"], 1, /36 orders are gone/);
  await p.expect("back", ["reset"], 0, /1 of 3/);
  if (tonight(seed).fault !== "stove" || !(await p.sh(`${R} LLEN orders`)).out.includes("36")) failed("handover: reset gives another night");
  await p.sh(`${R} DEL stove; sleep 1`); await p.expect("open", ["check"], 0, /2 of 3/); p.write("checked.txt", said(seed)); await p.expect("facts", ["check"], 0, /3 of 3/);
  const night = async (what, text, pattern) => { p.write("runbook.sh", text); await p.expect(what, ["check"], 1, pattern); };
  await night("nothing", "true\n", /(power cut in the kitchen|nobody can read)\. - (\d+ orders still wait|Order \d+ still waits)/);
  await night("throw all away", `${R} DEL orders stove\n`, /(orders are|Order \d+ is) gone|served more than once/);
  await night("restart only", "docker restart kitchen-1 kitchen-2\n", /orders still wait/);
  await night("good for the stove only", good("runbook.sh"), /nobody can read\. - \d+ orders still wait/);
  p.write("kitchen.mjs", good("kitchen.mjs")); await p.sh("sh system.sh");
  await night("a stove that is taken from a cook", `${R} DEL stove\n`, /many customers, and nothing broken.*(gone|more than once)|more than once|gone/);
  await night("readable ones put aside", `docker stop kitchen-1 kitchen-2; ${R} DEL stove; ${R} EVAL "while redis.call('lmove', 'orders', 'aside', 'LEFT', 'RIGHT') do end" 0; docker start kitchen-1 kitchen-2\n`, /put aside, but everybody can read|were put aside that everybody can read/);
  p.write("runbook.sh", good("runbook.sh")); await p.expect("and yet", ["check"], 0, /Level solved/);
}
