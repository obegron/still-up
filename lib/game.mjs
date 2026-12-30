// The game itself. It prints nothing: the command line (cli.mjs) and the page (web.mjs) show what comes from here.
// Both give a `ui`: step(text, work) does some work and tells how it goes, note(text) is something to know, progress(text) a detail.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as files from "./files.mjs";
import * as state from "./state.mjs";
import { Nothing, Problem } from "./text.mjs";
import * as vm from "./vm.mjs";

const levels = fileURLToPath(new URL("../levels/", import.meta.url));
// A level is a folder: level.mjs says what everybody may know, files/ is what the player gets, and spoilers/goals.mjs
// has the story, hints and checks, with before() and after() for what happens around the start of system.sh.
export async function level(id) {
  const about = (await import(new URL(`../levels/${id}/level.mjs`, import.meta.url))).default;
  const secret = await import(new URL(`../levels/${id}/spoilers/goals.mjs`, import.meta.url));
  return { make: dir => fs.cpSync(path.join(levels, id, "files"), dir, { recursive: true }), ...about, ...secret };
}
// All levels: the story in its order, then the side jobs and the night shift, which belong to no story
export async function catalogue() {
  const ids = fs.readdirSync(levels).filter(id => fs.existsSync(path.join(levels, id, "level.mjs")));
  return (await Promise.all(ids.map(level))).sort((a, b) => ((a.side ? 1 : 0) + (a.night ? 1 : 0)) - ((b.side ? 1 : 0) + (b.night ? 1 : 0)) || (a.side ? a.difficulty - b.difficulty || a.id.localeCompare(b.id) : a.chapter - b.chapter));
}

// The level that is played now, with its state in `all`
export async function current({ needsVm = true } = {}) {
  const all = state.load(), mine = all.levels[all.playing];
  if (!mine) throw new Problem("You are not playing a level yet. Begin with: npx still-up start");
  if (needsVm && !await vm.running()) throw new Problem(`The machine does not run. Start it with: npx still-up start`);
  return { all, mine, lvl: await level(all.playing) };
}
export const goalOf = (lvl, mine) => lvl.goals[mine.done.length];
export const solved = (lvl, mine) => mine?.done?.length === lvl.goals.length;
const fresh = () => ({ done: [], hints: {}, clean: true, started: false, failed: undefined, checks: 0, began: Date.now(), ended: undefined });
// A level of the night shift is another one each time: its number says which. "reset" goes back to the same one
const anyNumber = () => Number(process.env.STILL_UP_SEED) || 1 + Math.floor(Math.random() * 1e6);
// What somebody can show when a level is solved, as text. Nothing in it tells who they are. It is made on their own computer, so it is for fun
export function result(lvl, mine) {
  const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`, hints = Object.values(mine.hints).reduce((a, b) => a + b, 0), minutes = mine.began && mine.ended && Math.max(1, Math.round((mine.ended - mine.began) / 60000));
  const how = [minutes && count(minutes, "minute"), mine.checks && count(mine.checks, "check"), hints ? count(hints, "hint") : "no hints", mine.failed !== undefined && `${count(mine.failed, "failed call")} of ${lvl.callers}`].filter(Boolean);
  return `Still Up: "${lvl.title}" is solved\n${how.join(", ")}\nnpx still-up start ${lvl.id}${lvl.night ? `   (night ${mine.seed})` : ""}`;
}
// The next one of the story, or nothing if it is at its end
export const nextLevel = (every, all) => every.find(l => !l.side && !all.levels[l.id]?.solved);

// The page and a terminal can be open together. What changes the machine is done by one of them at a time
const lock = path.join(state.home, "busy");
export function isBusy() {
  let pid; try { pid = Number(fs.readFileSync(lock, "utf8")); } catch { return false; }
  try { process.kill(pid, 0); return pid > 0; } catch (error) { return error.code === "EPERM"; }
}
async function alone(work) {
  fs.mkdirSync(state.home, { recursive: true });
  const take = () => fs.writeFileSync(lock, String(process.pid), { flag: "wx" });
  try { take(); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (isBusy()) throw new Problem("The game is busy in another window. Wait until it is done there.");
    fs.rmSync(lock, { force: true }); take();
  }
  try { return await work(); } finally { fs.rmSync(lock, { force: true }); }
}

function deliver(lvl, mine) {   // a new message comes into the folder
  const goal = goalOf(lvl, mine), inbox = path.join(mine.dir, "INBOX.md");
  for (const [to, from] of Object.entries(goal.files ?? {})) fs.copyFileSync(path.join(levels, lvl.id, "spoilers", from), path.join(mine.dir, to));
  fs.appendFileSync(inbox, `${mine.done.length ? "\n" : ""}# ${mine.done.length + 1}. ${goal.title}\n\n${goal.message}\n\n**Your task.** ${goal.goal}\n`);
}
// The files of a level, none of them younger than the story
function original(lvl, mine) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-")), day = new Date(Date.parse(`${lvl.clock}Z`) - 864e5);
  lvl.make(dir, mine.seed);
  for (const name of files.list(dir)) { const file = path.join(dir, name); if (fs.statSync(file).mtime > day) fs.utimesSync(file, day, day); }
  return dir;
}
const keepIn = id => path.join(state.home, "old", `${id}-${new Date().toISOString().slice(0, 19).replace(/:/g, ".")}`);

function putBack(lvl, mine) {
  const from = original(lvl, mine), keep = keepIn(lvl.id);
  try {
    // The inbox is ours, and not worth keeping
    fs.rmSync(path.join(mine.dir, "INBOX.md"), { force: true });
    return files.restore(from, mine.dir, keep) ? keep : undefined;
  } finally { fs.rmSync(from, { recursive: true }); }
}
// In the machine, "task" shows the last message of the inbox
const TASK = `cat > /usr/local/bin/task <<'END'
#!/bin/sh
# From the game: shows your current task again
width=$(stty size 2>/dev/null | cut -d' ' -f2); [ "\${width:-0}" -ge 20 ] || width=80
awk -v width="$width" '/^# [0-9]+[.] /{n=0; sub(/^# /, "")} {line[n++]=$0}
END { print ""; for (i=0; i<n; i++) { if (line[i] ~ /^  / || line[i] == "") { print line[i]; continue }
  sub(/^[*][*]Your task[.][*][*]/, "Your task:", line[i]); words=split(line[i], word, " "); text=word[1]
  for (w=2; w<=words; w++) if (length(text) + length(word[w]) + 2 > width) { print text; text=word[w] } else text=text " " word[w]
  print text } print "" }' /mnt/host/INBOX.md
END
chmod +x /usr/local/bin/task`;
async function startSystem(lvl, { seed }) {
  await lvl.prepare?.(vm);
  await vm.clock(lvl.clock);
  await lvl.before?.(vm);
  await vm.mustExec("sh system.sh");
  const ready = lvl.ready ? await lvl.ready(vm) : lvl.port ? await vm.answers(lvl.port) : await vm.wait(lvl.servers);
  await lvl.after?.(vm, seed);
  for (let on = 1; on <= (lvl.machines ?? 1); on++) await vm.exec(TASK, { on: lvl.machines > 1 ? on : undefined });
  return ready;
}
const remember = ui => ui.step("Remembering this moment", vm.checkpoint);
const portIsFree = port => new Promise(resolve => {
  const server = net.createServer().on("error", () => resolve(false)).listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
});

// Without a wish, it goes on with the story
export const start = ({ wish, folder }, ui) => alone(async () => {
  const all = state.load(), every = await catalogue();
  const open = every.find(l => l.id === all.playing && !solved(l, all.levels[l.id])) ?? nextLevel(every, all);
  if (!wish && !open) throw new Problem(`You have solved the whole story! There are side jobs too, see npx still-up. To play any level: npx still-up start LEVEL`);
  const lvl = wish ? every.find(l => l.id === wish) : open, id = lvl?.id;
  if (!lvl) throw new Problem(`There is no level "${wish}". There are: ${every.map(l => l.id).join(", ")}`);

  if (await vm.running()) {
    const last = every.find(l => l.id === all.playing);
    if (!last || !solved(last, all.levels[last.id])) throw new Problem(`The machine runs already${last ? `, with level ${last.id}` : ""}. "npx still-up task" shows where you are, "npx still-up stop" stops it.`);
    await ui.step("Stopping the machine of the last level", vm.stop);
  }
  let mine = all.levels[id];
  const dir = path.resolve(folder ?? mine?.dir ?? path.join(os.homedir(), "still-up", id));
  if (mine?.dir !== dir || !fs.existsSync(dir)) {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Problem(`${dir} is not empty. Choose another folder: npx still-up start ${id} --dir FOLDER`);
    mine = all.levels[id] = { dir, solved: mine?.solved };
  }
  // Where the repair is in the files, a new machine can go on with them. Otherwise the level begins again.
  const goOn = mine.started && lvl.repairedInFiles && !solved(lvl, mine);
  let keep;
  if (goOn) mine.clean = false;
  else { Object.assign(mine, fresh(), { seed: anyNumber() }); keep = putBack(lvl, mine); }
  all.playing = id; state.save(all);

  ui.level?.(lvl);
  mine.portTaken = !!lvl.port && !await portIsFree(lvl.port);   // then the page has no link to the website: it would open the other program
  if (mine.portTaken) ui.note(`Port ${lvl.port} of your computer is in use by another program, so your browser cannot open the website. In the machine everything works.`);
  if (lvl.kubernetes && !await vm.isPrepared(lvl)) await ui.step("Building a small Kubernetes. Only this once, it takes about four minutes", () => vm.prepare(lvl));
  const port = await ui.step(lvl.machines > 1 ? `Starting ${lvl.machines} computers` : "Starting a computer", () => vm.start(dir, line => { if (/download/i.test(line)) ui.progress(line.replace("[tinydock] ", "")); }, lvl));
  try {
    await ui.step("Getting its programs", () => Promise.all(lvl.images.map(image => vm.pull(port, image))));
    const ready = await ui.step(`Starting the company${lvl.wait ? `, ${lvl.wait}` : ""}`, () => startSystem(lvl, mine));
    if (!ready) ui.note("Not everything answers. That can be because of your changes: look with docker ps -a and docker logs.");
    if (mine.clean) await remember(ui);
  } catch (error) { await vm.stop().catch(() => {}); throw error; }
  mine.started = true; state.save(all);
  if (!goOn) deliver(lvl, mine);
  return { lvl, mine, keep };
});

export async function hint() {
  const { all, mine, lvl } = await current({ needsVm: false }), goal = goalOf(lvl, mine);
  if (!goal) throw new Nothing("You have solved this level. No hints needed.");
  const seen = mine.hints[goal.id] ?? 0, number = Math.min(seen + 1, goal.hints.length);
  if (number > seen) { mine.hints[goal.id] = number; state.save(all); }
  return { number, of: goal.hints.length, again: number === seen, text: goal.hints[number - 1] };
}

// Gives the result of the check: { wrong } or { right, failed }. `next` is true if there is another task
export const check = ui => alone(async () => {
  const { mine: { dir, done, seed }, lvl } = await current(), goal = lvl.goals[done.length];
  if (!goal) throw new Nothing("You have solved this level already. To play it again: npx still-up reset");
  const result = await ui.step(`Checking: ${goal.title}`, () => goal.check({ vm, dir, seed, tell: ui.progress }));   // tell(text): what a long check does now. Nothing that the task does not say
  const all = state.load(), mine = all.levels[lvl.id];   // again: somebody may have asked for a hint meanwhile
  if (result.failed !== undefined) mine.failed = result.failed;
  mine.checks = (mine.checks ?? 0) + 1;
  if (!result.wrong) { mine.done.push(goal.id); if (solved(lvl, mine)) { mine.solved = true; mine.ended = Date.now(); } }
  state.save(all);
  const next = !result.wrong && !!goalOf(lvl, mine);
  if (next) deliver(lvl, mine);
  return { ...result, lvl, mine, next, all };
});

export const reset = ui => alone(async () => {
  const { all, mine, lvl } = await current();
  const keep = putBack(lvl, mine);
  if (mine.clean) await ui.step("Going back", vm.reset);
  else {   // this machine was started with changed files, so it has no beginning to go back to
    await ui.step("Starting the company again", () => startSystem(lvl, mine));
    await remember(ui);
  }
  Object.assign(mine, fresh(), { started: true }); state.save(all);
  deliver(lvl, mine);
  return { lvl, mine, keep };
});

// Gives the level if it is not solved yet
export const stop = ui => alone(async () => {
  if (!await vm.running()) throw new Nothing("The machine does not run.");
  await ui.step("Stopping", vm.stop);
  const all = state.load(), lvl = (await catalogue()).find(l => l.id === all.playing);
  return !lvl || solved(lvl, all.levels[lvl.id]) ? undefined : lvl;
});
