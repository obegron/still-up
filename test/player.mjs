// Plays levels in VMs of their own, through the command line, as a player would.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/still-up.mjs", import.meta.url)), tinydock = fileURLToPath(new URL("../bin/tinydock.mjs", import.meta.resolve("tinydock")));
export const base = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-play-"));
let bad = 0;
const LIMIT = process.env.TINYDOCK_JIT === "0" ? 5400 : 1800;   // seconds. Without its JIT, tinydock is several times slower, and the verdicts must be the same
export const failed = why => { bad++; console.log(`FAIL ${why}`); };
export function player(name) {
  const home = path.join(base, name), dir = path.join(home, "files"), vm = `still-up-test-${name}-${process.pid}`, env = { ...process.env, STILL_UP_HOME: home, STILL_UP_VM: vm };
  const run = (...args) => new Promise(done => {
    const child = spawn(process.execPath, args, { env }); let out = ""; const late = setTimeout(() => { out += `\n(took more than ${LIMIT} s)`; child.kill(); }, LIMIT * 1e3);
    child.stdout.on("data", d => out += d); child.stderr.on("data", d => out += d); child.on("close", code => { clearTimeout(late); done({ code, out }); });
  });
  const game = (...args) => run(bin, ...args), sh = (command, on) => run(tinydock, "exec", "--vm", on ? `${vm}/${on}` : vm, "--cwd", "/mnt/host", command);
  const file = f => path.join(dir, f), read = f => fs.readFileSync(file(f), "utf8"), write = (f, text) => fs.writeFileSync(file(f), text);
  // With STILL_UP_WATCH, the visitor of the dashboard is there all the time: a level must be the same with it
  let visitor;
  const watch = () => { if (!process.env.STILL_UP_WATCH || visitor?.exitCode === null) return; let seen = 0; visitor = spawn(process.execPath, [bin, "watch"], { env }); visitor.stdout.on("data", d => seen += (String(d).match(/^[✓✗]/gm) ?? []).length); visitor.on("close", () => console.log(`     ${name}: the visitor has asked ${seen} times`)); };
  async function expect(what, args, code, pattern) {
    if (args[0] === "stop" || args[0] === "start") visitor?.kill("SIGINT");
    if (process.env.STILL_UP_WATCH && args[0] === "check") await new Promise(done => setTimeout(done, 7000));   // so that somebody comes between two checks
    const from = Date.now(), result = await game(...args); if (args[0] === "start" && !result.code) watch(); const ok = result.code === code && pattern.test(result.out.replace(/\s+/g, " "));
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)${ok ? "" : `\n--- exit code ${result.code}, wanted ${code} and ${pattern}\n${result.out}---`}`);
  }
  // Writes a file again with some of its text replaced
  const edit = (f, ...pairs) => { let text = read(f); for (const [from, to] of pairs) { if (!text.includes(from)) throw new Error(`${f} has no ${from}`); text = text.replaceAll(from, to); } write(f, text); };
  return { edit, dir, home, env, end: () => visitor?.kill("SIGINT"), game, sh, read, write, expect, file };
}
// Runs players, four at the same time, and stops the machine of each at the end. More at once only slow each other down
export async function play(players, atOnce = Number(process.env.STILL_UP_AT_ONCE) || 4) {
  const waiting = Object.entries(players); if (!waiting.length) failed("nothing was played: no level begins with that name");
  const one = async (name, scenario) => {
    const p = player(name), from = Date.now();
    try { await scenario(p); } catch (error) { failed(`${name}: ${error.stack}`); }
    p.end(); await p.game("stop");
    console.log(`     ${name} is done after ${((Date.now() - from) / 1000).toFixed(0)} s`);
  };
  // A level with several machines counts as two players
  const cost = name => /^(registry|swarm|k8s|six)/.test(name) ? Math.min(2, atOnce) : 1; let free = atOnce;
  await new Promise(done => {
    const go = () => {
      if (!waiting.length && free === atOnce) return done();
      while (waiting.length && cost(waiting[0][0]) <= free) { const [name, scenario] = waiting.shift(); free -= cost(name); one(name, scenario).then(() => { free += cost(name); go(); }); }
    };
    go();
  });
  fs.rmSync(base, { recursive: true });
  console.log(bad ? `${bad} FAILED` : "all right"); process.exitCode = bad ? 1 : 0;
}
