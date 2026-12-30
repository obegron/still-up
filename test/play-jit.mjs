// SPOILERS for level jit
import fs from "node:fs";

const file = (where, name) => fs.readFileSync(new URL(`../levels/jit/${where}/${name}`, import.meta.url), "utf8"), good = name => file("spoilers/good", name), old = name => file("files", name);
const change = (text, ...pairs) => { for (const [a, b] of pairs) { if (text.split(a).length !== 2) throw new Error(`not there once: ${a}`); text = text.replace(a, () => b); } return text; };
const begin = p => p.expect("start", ["start", "jit", "--dir", p.dir], 0, /^(?![^]*Not everything answers)[^]*1 of 4: He never looks twice/);
const out = async (p, files) => { for (const [name, text] of Object.entries(files)) p.write(name, text); await p.sh("sh system.sh"); };
const BUSY = /    if \(waiting > 20\) \{[^]*?\n    \}\n/, patient = text => text.replace(BUSY, "");
const COUNT = /    const asked = [^]*?\n(?=  \} catch)/, NOTES = /    const times = await redis\("RPUSH"[^]*?\n(?=  \} catch)/;

export async function right(p) {   // one after the other, as the hints say
  await begin(p); await p.expect("nothing done", ["check"], 1, /corrected number 17: it costs \d+ kroner now.*149 /);
  const jit = change(old("jit.mjs"), ["{ n, to, text } =", "{ n, to, text, name } ="], ["`heart:${n}:${to}`", "`heart:${name}`"]);
  const notes = good("office.mjs").replace(COUNT, () => old("office.mjs").match(NOTES)[0].replace("`asked:${n}:${to}`", "`asked:${name(text, to)}`").replace("{ n, to, text })", "{ n, to, text, name: name(text, to) })"));
  await out(p, { "office.mjs": notes, "jit.mjs": jit }); await p.expect("fresh", ["check"], 0, /195 kroner, in every language.*2 of 4/);
  await p.expect("full of notes", ["check"], 1, /Mr\. Jit has not learned it/);
  await out(p, { "office.mjs": change(good("office.mjs"), ["times % ENOUGH === 0", "times >= ENOUGH"]) }); await p.expect("memory", ["check"], 0, /Which robot\?.*3 of 4/);
  await p.expect("too busy", ["check"], 1, /did not get them into his head/);
  await out(p, { "office.mjs": good("office.mjs"), "jit.mjs": good("jit.mjs"), "system.sh": good("system.sh") }); await p.expect("busy", ["check"], 0, /good under pressure.*4 of 4/);
  await p.expect("all, and it tells how far it is", ["check"], 0, /Correcting 25 texts while he learns.*Correcting number 42.*The robot reads.*Everybody has asked 5 times.*Level solved/);
}
// The name has the time of the last correction. He keeps his notes, but Redis forgets; and each job is in the line only once
export async function other(p) {
  await begin(p);
  await out(p, {
    "office.mjs": change(old("office.mjs"), ["const LANGUAGES", 'const TIMES = "/data/times.json", corrected = fs.existsSync(TIMES) ? JSON.parse(fs.readFileSync(TIMES, "utf8")) : {};\nconst LANGUAGES'],
      ["async function remember(n, to, text, translation, who) {", "async function remember(n, to, text, translation, who, name) {"], ["`asked:${n}:${to}`", "`asked:${name}`"],
      ['if (times >= ENOUGH) await redis("RPUSH", "learn", JSON.stringify({ n, to, text }));', 'if (times >= ENOUGH && await redis("SET", `job:${name}`, 1, "NX", "EX", 20)) await redis("RPUSH", "learn", JSON.stringify({ n, to, text, name }));'],
      ["  const known = await redis(\"GET\", `heart:${n}:${to}`);", "  const text = texts[n], name = `${n}:${corrected[n] ?? 0}:${to}`, known = await redis(\"GET\", `heart:${name}`);"],
      ["const text = texts[n], translation = await", "const translation = await"], ["translation, who);\n  return", "translation, who, name);\n  return"],
      ["texts[n] = body.trim();", "texts[n] = body.trim(); corrected[n] = Date.now(); fs.writeFileSync(TIMES, JSON.stringify(corrected));"]),
    "jit.mjs": change(patient(old("jit.mjs")), ["{ n, to, text } =", "{ n, to, text, name } ="], ["`heart:${n}:${to}`", "`heart:${name}`"]),
    "system.sh": change(old("system.sh"), ["--maxmemory 2mb", "--maxmemory 2mb --maxmemory-policy allkeys-lru"]),
  });
  await p.expect("fresh", ["check"], 0, /2 of 4/); await p.expect("memory", ["check"], 0, /3 of 4/); await p.expect("busy", ["check"], 0, /4 of 4/); await p.expect("all", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // what helps only for now, or costs too much
  await begin(p);
  await p.sh("docker exec redis redis-cli FLUSHALL"); await p.expect("only emptied", ["check"], 1, /We corrected number 17/);
  const nothing = change(old("office.mjs"), ["  if (known) return known;\n", ""]); await out(p, { "office.mjs": nothing }); await p.expect("no memory is fresh", ["check"], 0, /2 of 4/);
  await p.expect("but it is work", ["check"], 1, /Mr\. Jit has not learned it/);
  await out(p, { "office.mjs": good("office.mjs"), "jit.mjs": good("jit.mjs"), "system.sh": change(good("system.sh"), ["--maxmemory 2mb", "--maxmemory 64mb"]) }); await p.expect("a bigger head", ["check"], 1, /has another size now/);
}
// A correction deletes what he knows, but not what he is learning
export async function race(p) {
  await begin(p);
  const forget = 'for (const to of LANGUAGES) await redis("DEL", `heart:${n}:${to}`, `asked:${n}:${to}`);\n      return res.end("Corrected';
  await out(p, { "office.mjs": change(old("office.mjs"), ['return res.end("Corrected', forget], ["times >= ENOUGH", "times % ENOUGH === 0"]), "jit.mjs": patient(old("jit.mjs")), "system.sh": good("system.sh") });
  await p.expect("fresh", ["check"], 0, /2 of 4/); await p.expect("memory", ["check"], 0, /3 of 4/); await p.expect("busy", ["check"], 0, /4 of 4/);
  await p.expect("in the very moment", ["check"], 1, /corrected 25 texts while Mr\. Jit was learning them/);
}
