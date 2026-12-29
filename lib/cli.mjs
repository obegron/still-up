import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as files from "./files.mjs";
import * as state from "./state.mjs";
import { bold, cyan, dim, green, Problem, red, say, wrap, yellow } from "./text.mjs";
import * as vm from "./vm.mjs";

const levels = fileURLToPath(new URL("../levels/", import.meta.url));
// A level is a folder: level.mjs says what everybody may know, files/ is what the player gets, and spoilers/goals.mjs
// has the story, hints and checks, with before() and after() for what happens around the start of system.sh.
export async function level(id) {
  const about = (await import(new URL(`../levels/${id}/level.mjs`, import.meta.url))).default;
  const secret = await import(new URL(`../levels/${id}/spoilers/goals.mjs`, import.meta.url));
  return { make: dir => fs.cpSync(path.join(levels, id, "files"), dir, { recursive: true }), ...about, ...secret };
}
// All levels: the story in its order, and then the side jobs, which belong to no story
export async function catalogue() {
  const ids = fs.readdirSync(levels).filter(id => fs.existsSync(path.join(levels, id, "level.mjs")));
  return (await Promise.all(ids.map(level))).sort((a, b) => (a.side ? 1 : 0) - (b.side ? 1 : 0) || (a.side ? a.difficulty - b.difficulty || a.id.localeCompare(b.id) : a.chapter - b.chapter));
}

const help = `usage: npx still-up                 the levels, and where you are
       npx still-up start           begin, or go on with the story
       npx still-up start LEVEL     play any level. --dir FOLDER: put its files there
       npx still-up task            read the current task again
       npx still-up shell           a shell in the machine. If a level has several: shell 2
       npx still-up hint            a small hint, then a bigger one
       npx still-up check           is it right? You can check as often as you like
       npx still-up reset           everything back to the beginning
       npx still-up stop            stop the machine. Your files stay`;

// The level that is played now, with its state in `all`
async function current({ needsVm = true } = {}) {
  const all = state.load(), mine = all.levels[all.playing];
  if (!mine) throw new Problem("You are not playing a level yet. Begin with: npx still-up start");
  if (needsVm && !await vm.running()) throw new Problem(`The machine does not run. Start it with: npx still-up start`);
  return { all, mine, lvl: await level(all.playing) };
}
const goalOf = (lvl, mine) => lvl.goals[mine.done.length];
const solved = (lvl, mine) => mine?.done?.length === lvl.goals.length;
const fresh = () => ({ done: [], hints: {}, clean: true, started: false, failed: undefined });

function deliver(lvl, mine) {   // a new message: into the folder and on the screen
  const goal = goalOf(lvl, mine), inbox = path.join(mine.dir, "INBOX.md");
  for (const [to, from] of Object.entries(goal.files ?? {})) fs.copyFileSync(path.join(levels, lvl.id, "spoilers", from), path.join(mine.dir, to));
  fs.appendFileSync(inbox, `${mine.done.length ? "\n" : ""}# ${mine.done.length + 1}. ${goal.title}\n\n${goal.message}\n\n**Your task.** ${goal.goal}\n`);
  show(lvl, mine);
}
function show(lvl, mine) {
  const goal = goalOf(lvl, mine);
  console.log(`\n${bold(`${mine.done.length + 1} of ${lvl.goals.length}: ${goal.title}`)}\n`);
  console.log(wrap(goal.message).replace(/^([A-Z][A-Z ]+)(?=[,:])/gm, (_, who) => cyan(who)));
  console.log(`\n${yellow("Your task")}\n${wrap(goal.goal)}\n`);
}

const step = async (text, work) => {
  const from = Date.now(); process.stdout.write(`${text} ... `);
  try { const result = await work(); console.log(dim(`${((Date.now() - from) / 1000).toFixed(0)} s`)); return result; }
  catch (error) { console.log(red("failed")); throw error; }
};
// The files of a level, none of them younger than the story
function original(lvl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-")), day = new Date(Date.parse(`${lvl.clock}Z`) - 864e5);
  lvl.make(dir);
  for (const name of files.list(dir)) { const file = path.join(dir, name); if (fs.statSync(file).mtime > day) fs.utimesSync(file, day, day); }
  return dir;
}
const keepIn = id => path.join(state.home, "old", `${id}-${new Date().toISOString().slice(0, 19).replace(/:/g, ".")}`);

function putBack(lvl, mine) {
  const from = original(lvl), keep = keepIn(lvl.id);
  try {
    // The inbox is ours, and not worth keeping
    fs.rmSync(path.join(mine.dir, "INBOX.md"), { force: true });
    return files.restore(from, mine.dir, keep) ? keep : undefined;
  } finally { fs.rmSync(from, { recursive: true }); }
}
async function startSystem(lvl) {
  await lvl.prepare?.(vm);
  await vm.clock(lvl.clock);
  await lvl.before?.(vm);
  await vm.mustExec("sh system.sh");
  const ready = lvl.ready ? await lvl.ready(vm) : lvl.port ? await vm.answers(lvl.port) : await vm.wait(lvl.servers);
  await lvl.after?.(vm);
  return ready;
}
const remember = () => step("Remembering this moment", vm.checkpoint);
const portIsFree = port => new Promise(resolve => {
  const server = net.createServer().on("error", () => resolve(false)).listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
});

const commands = {
  async start(args) {
    const all = state.load(), every = await catalogue(), story = every.filter(l => !l.side), at = args.indexOf("--dir"), folder = at >= 0 ? args[at + 1] : undefined;
    if (at >= 0 && !folder) throw new Problem("--dir needs a folder.");
    const [wish] = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
    const open = every.find(l => l.id === all.playing && !solved(l, all.levels[l.id])) ?? story.find(l => !all.levels[l.id]?.solved);
    if (!wish && !open) throw new Problem(`You have solved the whole story! There are side jobs too, see npx still-up. To play any level: npx still-up start LEVEL`);
    const lvl = wish ? every.find(l => l.id === wish) : open, id = lvl?.id;
    if (!lvl) throw new Problem(`There is no level "${wish}". There are: ${every.map(l => l.id).join(", ")}`);

    if (await vm.running()) {
      const last = every.find(l => l.id === all.playing);
      if (!last || !solved(last, all.levels[last.id])) throw new Problem(`The machine runs already${last ? `, with level ${last.id}` : ""}. "npx still-up task" shows where you are, "npx still-up stop" stops it.`);
      await step("Stopping the machine of the last level", vm.stop);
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
    else { Object.assign(mine, fresh()); keep = putBack(lvl, mine); }
    all.playing = id; state.save(all);

    console.log(bold(`\n${lvl.title}\n`));
    if (lvl.port && !await portIsFree(lvl.port)) say(yellow(`Port ${lvl.port} of your computer is in use by another program, so your browser cannot open the website. In the machine everything works.`));
    if (lvl.kubernetes && !await vm.isPrepared(lvl)) await step("Building a small Kubernetes. Only this once, it takes about four minutes", () => vm.prepare(lvl));
    const port = await step(lvl.machines > 1 ? `Starting ${lvl.machines} computers` : "Starting a computer", () => vm.start(dir, line => { if (/download/i.test(line)) process.stdout.write(`\n  ${line.replace("[tinydock] ", "")} `); }, lvl));
    try {
      await step("Getting its programs", () => Promise.all(lvl.images.map(image => vm.pull(port, image))));
      const ready = await step(`Starting the company${lvl.wait ? `, ${lvl.wait}` : ""}`, () => startSystem(lvl));
      if (!ready) say(yellow("Not everything answers. That can be because of your changes: look with docker ps -a and docker logs."));
      if (mine.clean) await remember();
    } catch (error) { await vm.stop().catch(() => {}); throw error; }
    mine.started = true; state.save(all);
    if (goOn) show(lvl, mine); else deliver(lvl, mine);
    if (keep) say(`Your files from last time are kept in ${keep}.`);
    say(`Your files are in ${dir}. The machine has the same folder, so you can use your own editor.`);
    console.log(`\n  ${bold("npx still-up shell")}   look around\n  ${bold("npx still-up hint")}    if you are stuck\n  ${bold("npx still-up check")}   when you think it is right\n`);
  },

  async task() {
    const { lvl, mine } = await current({ needsVm: false });
    if (goalOf(lvl, mine)) show(lvl, mine); else say(`You have solved this level. To play it again: npx still-up reset. For the next one: npx still-up start`);
  },

  async shell([number]) {
    const { mine, lvl } = await current(), machines = lvl.machines ?? 1;
    if (number !== undefined && !(/^\d$/.test(number) && number >= 1 && number <= machines)) throw new Problem(machines > 1 ? `There are the machines 1 to ${machines}. For example: npx still-up shell 2` : "This level has only one machine: npx still-up shell");
    if (machines > 1) console.log(dim(`This is machine ${number ?? 1} of ${machines}.${number ? "" : " For another one: npx still-up shell 2"}`));
    console.log(dim(wrap(`You are root in the machine, in the folder that is ${mine.dir} on your computer. "docker ps" shows what runs, "cat INBOX.md" your task. Leave with exit.`)));
    await vm.shell(machines > 1 ? number ?? 1 : undefined);   // its exit code is that of the player's last command, and no failure of ours
  },

  async hint() {
    const { all, mine, lvl } = await current({ needsVm: false }), goal = goalOf(lvl, mine);
    if (!goal) return say("You have solved this level. No hints needed.");
    const seen = mine.hints[goal.id] ?? 0, now = Math.min(seen + 1, goal.hints.length);
    if (now > seen) { mine.hints[goal.id] = now; state.save(all); } else say(dim("That was the last hint for this task. Here it is again:"));
    console.log(`\n${yellow(`Hint ${now} of ${goal.hints.length}`)}\n${wrap(goal.hints[now - 1])}\n`);
  },

  async check() {
    const { all, mine, lvl } = await current(), goal = goalOf(lvl, mine);
    if (!goal) return say("You have solved this level already. To play it again: npx still-up reset");
    process.on("SIGINT", () => {});   // a check that has moved the clock must be able to put it back
    const result = await step(`Checking: ${goal.title}`, () => goal.check({ vm, dir: mine.dir }));
    if (result.failed !== undefined) mine.failed = result.failed;
    if (result.wrong) {
      console.log(`\n${red("Not yet.")}`);
      for (const line of result.wrong) console.log(wrap(`- ${line}`));
      console.log();
      return 1;
    }
    mine.done.push(goal.id); if (solved(lvl, mine)) mine.solved = true;
    state.save(all);
    console.log(`\n${green("Right!")} ${wrap(result.right)}`);
    if (result.failed) say(yellow(`The ${lvl.callers} noticed, though: ${result.failed} of their calls failed.`));
    else if (result.failed === 0) say(green(`And the ${lvl.callers} noticed nothing: not one failed call.`));
    if (goalOf(lvl, mine)) { deliver(lvl, mine); return; }
    const hints = Object.values(mine.hints).reduce((a, b) => a + b, 0);
    console.log(`\n${wrap(lvl.end).replace(/^([A-Z]+)(?=:)/gm, (_, who) => cyan(who))}\n`);
    console.log(`${bold("Level solved.")} Hints: ${hints}.${mine.failed === undefined ? "" : ` Failed calls: ${mine.failed}.`}\n`);
    const next = (await catalogue()).find(l => !l.side && !all.levels[l.id]?.solved);
    say(next ? `When you are ready for the next one, "${next.title}": npx still-up start` : "You have solved the whole story!");
    say(`"npx still-up stop" stops the machine. Your files stay in ${mine.dir}.`);
  },

  async reset() {
    const { all, mine, lvl } = await current();
    const keep = putBack(lvl, mine);
    if (mine.clean) await step("Going back", vm.reset);
    else {   // this machine was started with changed files, so it has no beginning to go back to
      await step("Starting the company again", () => startSystem(lvl));
      await remember();
    }
    Object.assign(mine, fresh(), { started: true }); state.save(all);
    if (keep) say(`Everything is as in the beginning. Your changed files are kept in ${keep}.`);
    else say("Everything is as in the beginning.");
    deliver(lvl, mine);
  },

  async stop() {
    if (!await vm.running()) return say("The machine does not run.");
    await step("Stopping", vm.stop);
    const all = state.load(), lvl = (await catalogue()).find(l => l.id === all.playing);
    if (!lvl || solved(lvl, all.levels[lvl.id])) return;
    say(lvl.repairedInFiles ? "Your files are still there. Go on with: npx still-up start"
      : "A new machine begins this level again. Your files are kept. Start it with: npx still-up start");
  },
};

async function overview() {
  const all = state.load(), runs = await vm.running(), every = await catalogue();
  console.log(`\n${bold("Still Up")}  ${dim("Something is broken, and you are on call.")}\n`);
  console.log(wrap("Nordlys Parcels: three people, one van, one website. You are the one who knows about computers. The company grows, and you keep it up. Play the story from the top, or any level that you like.") + "\n");
  const line = l => {
    const mine = all.levels[l.id], here = runs && all.playing === l.id;
    const where = here && !solved(l, mine) ? yellow(`you are here, ${mine.done.length} of ${l.goals.length} done`) : mine?.solved ? green("solved") : "";
    console.log(`  ${bold(l.id.padEnd(10))}${l.title}  ${where}`);
    // Below it, all lines begin in the same column, also on a narrow screen such as that of a phone
    const below = text => wrap(text, Math.min(process.stdout.columns || 80, 80) - 12).replace(/^/gm, " ".repeat(12));
    console.log(dim(`${below(`${l.when.padEnd(10)}${"*".repeat(l.difficulty).padEnd(5, ".")}  about ${l.minutes} min  ${l.roles.join(", ")}${l.machines > 1 ? `  ${l.machines} machines, ${2 * l.machines} GB of memory` : ""}`)}\n${below(`You learn: ${l.learn}`)}`));
  };
  every.filter(l => !l.side).forEach(line);
  console.log(`\n${bold("Side jobs: hard, in any order")}\n${dim("Other people have computers too. These belong to no story, and expect that you know your way around.")}\n`);
  every.filter(l => l.side).forEach(line);
  console.log(`\n${help}\n`);
}

export async function main([command, ...rest]) {
  try {
    if (command === undefined) return await overview();
    if (["help", "--help", "-h"].includes(command)) return console.log(help);
    if (!Object.hasOwn(commands, command)) throw new Problem(`There is no command "${command}".\n${help}`);
    return await commands[command](rest);
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    console.error(error.message);
    return 1;
  }
}
