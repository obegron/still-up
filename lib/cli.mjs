// The game in a terminal: what each command prints
import { catalogue, check, current, goalOf, hint, nextLevel, reset, result, solved, start, stop } from "./game.mjs";
import * as state from "./state.mjs";
import { bold, cyan, dim, green, Nothing, Problem, red, say, wrap, yellow } from "./text.mjs";
import * as vm from "./vm.mjs";
import { watch } from "./watch.mjs";

const help = `usage: npx still-up                 the levels, and where you are
       npx still-up start           begin, or go on with the story
       npx still-up start LEVEL     play any level. --dir FOLDER: put its files there
       npx still-up task            read the current task again
       npx still-up shell           a shell in the machine. If a level has several: shell 2
       npx still-up run "COMMAND"   only one command, without a terminal. In machine 2: run 2 "COMMAND"
       npx still-up hint            a small hint, then a bigger one
       npx still-up check           is it right? You can check as often as you like
       npx still-up result          what you can show when a level is solved
       npx still-up watch           a visitor who asks for the website, again and again
       npx still-up reset           everything back to the beginning
       npx still-up stop            stop the machine. Your files stay
       npx still-up --app           the same in a window: your task beside a terminal
       npx still-up --web           ... or in your browser`;

const people = text => wrap(text).replace(/^([A-Z][A-Z. ]+)(?=[,:])/gm, (_, who) => cyan(who));
function show({ lvl, mine }) {
  const goal = goalOf(lvl, mine);
  console.log(`\n${bold(`${mine.done.length + 1} of ${lvl.goals.length}: ${goal.title}`)}\n`);
  console.log(people(goal.message));
  console.log(`\n${yellow("Your task")}\n${wrap(goal.goal)}\n`);
}
const ui = {
  async step(text, work) {
    const from = Date.now(), time = () => dim(`${((Date.now() - from) / 1000).toFixed(0)} s`); process.stdout.write(`${text} ... `);
    const alive = setInterval(() => process.stdout.write(`${time()} ... `), 15000);   // some checks take minutes
    try { const result = await work(); console.log(time()); return result; }
    catch (error) { console.log(red("failed")); throw error; }
    finally { clearInterval(alive); }
  },
  note: text => say(yellow(text)),
  progress: text => process.stdout.write(`\n  ${text} ... `),
  level: lvl => console.log(bold(`\n${lvl.title}\n`)),
};

// The number of the machine that somebody wants, if the level has several
function machine(lvl, number, like) {
  const machines = lvl.machines ?? 1;
  if (number !== undefined && !(/^\d$/.test(number) && number >= 1 && number <= machines)) throw new Problem(machines > 1 ? `There are the machines 1 to ${machines}. For example: npx still-up ${like}` : `This level has only one machine: npx still-up ${like.replace(" 2", "")}`);
  return machines > 1 ? Number(number ?? 1) : undefined;
}

const card = text => text.replace(/^/gm, "  ");

const commands = {
  async start(args) {
    const at = args.indexOf("--dir"), folder = at >= 0 ? args[at + 1] : undefined;
    if (at >= 0 && !folder) throw new Problem("--dir needs a folder.");
    const [wish] = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1)), now = await start({ wish, folder }, ui);
    show(now);
    if (now.keep) say(`Your files from last time are kept in ${now.keep}.`);
    say(`Your files are in ${now.mine.dir}. Edit them there with your own editor. The machine sees the same files, in /mnt/host, and that is where "shell" and "run" begin.`);
    say(dim("Docker is in the machine, and not on your computer. So \"docker\" and the scripts of a level, such as system.sh, only work in there: use \"shell\" or \"run\". The shell is the small one of BusyBox (ash), and not bash."));
    const list = [["shell", "look around"], ['run "docker ps"', "only one command, also for scripts and agents"], ["hint", "if you are stuck"], ["check", "when you think it is right"]];
    console.log(`\n${list.map(([command, why]) => `  ${bold(`npx still-up ${command}`.padEnd(30))}${why}`).join("\n")}\n`);
  },

  async task() {
    const now = await current({ needsVm: false });
    if (goalOf(now.lvl, now.mine)) show(now); else say(`You have solved this level. To play it again: npx still-up reset. For the next one: npx still-up start`);
  },

  async shell([number]) {
    const { mine, lvl } = await current(), on = machine(lvl, number, "shell 2");
    if (on) console.log(dim(`This is machine ${on} of ${lvl.machines}.${number ? "" : " For another one: npx still-up shell 2"}`));
    console.log(dim(wrap(`You are root in the machine, in /mnt/host. That is the folder ${mine.dir} of your computer. "docker ps" shows what runs, "task" your task. The shell is BusyBox ash, and not bash. Leave with exit.`)));
    await vm.shell(on);   // its exit code is that of the player's last command, and no failure of ours
  },

  // Its output and its exit code are those of the command, and nothing of ours is in between
  async run(args) {
    const { lvl } = await current(), numbered = args.length > 1 && /^\d+$/.test(args[0]), on = machine(lvl, numbered ? args[0] : undefined, 'run 2 "docker ps"');
    const command = args.slice(numbered ? 1 : 0).join(" "); if (!command.trim()) throw new Problem('Run what? For example: npx still-up run "docker ps"');
    return (await vm.run(command, on)).code;
  },

  async hint() {
    const { number, of, again, text } = await hint();
    if (again) say(dim("That was the last hint for this task. Here it is again:"));
    console.log(`\n${yellow(`Hint ${number} of ${of}`)}\n${wrap(text)}\n`);
  },

  async check() {
    process.on("SIGINT", () => {});   // a check that has moved the clock must be able to put it back
    const { wrong, right, failed, next, lvl, mine, all } = await check(ui);
    if (wrong) {
      console.log(`\n${red("Not yet.")}`);
      for (const line of wrong) console.log(wrap(`- ${line}`));
      console.log();
      return 1;
    }
    console.log(`\n${green("Right!")} ${wrap(right)}`);
    if (failed) say(yellow(`The ${lvl.callers} noticed, though: ${failed} of their calls failed.`));
    else if (failed === 0) say(green(`And the ${lvl.callers} noticed nothing: not one failed call.`));
    if (next) return show({ lvl, mine });
    console.log(`\n${people(lvl.end)}\n`);
    console.log(`${bold("Level solved.")} To show somebody:\n\n${card(result(lvl, mine))}\n`);
    const after = nextLevel(await catalogue(), all);
    say(after ? `When you are ready for the next one, "${after.title}": npx still-up start` : "You have solved the whole story!");
    say(`"npx still-up stop" stops the machine. Your files stay in ${mine.dir}.`);
  },

  async result() {
    const all = state.load(), solvedOnes = (await catalogue()).filter(l => solved(l, all.levels[l.id]));
    if (!solvedOnes.length) throw new Nothing("You have not solved a level yet. The result comes with the last task.");
    const last = solvedOnes.find(l => l.id === all.playing); console.log(`\n${(last ? [last] : solvedOnes).map(l => card(result(l, all.levels[l.id]))).join("\n\n")}\n`);
  },

  async watch() {
    const { lvl } = await current(); if (!lvl.watch) throw new Problem("In this level there is nothing to watch from outside.");
    const wide = Math.max(...lvl.watch.map(({ name }) => name.length));
    say(dim("Every five seconds, a visitor asks. It sees whether an answer comes, and not whether it is right. During a check it waits. Leave with Ctrl+C."));
    const stop = watch(lvl, ({ which, ok, ms, what }) => console.log(`${ok ? green("✓") : red("✗")} ${lvl.watch[which].name.padEnd(wide)}  ${ok ? `${ms} ms` : red(what)}`));
    await new Promise(done => { process.once("SIGINT", done); process.once("SIGTERM", done); }); stop();
  },

  async reset() {
    const now = await reset(ui);
    say(now.keep ? `Everything is as in the beginning. Your changed files are kept in ${now.keep}.` : "Everything is as in the beginning.");
    show(now);
  },

  async stop() {
    const lvl = await stop(ui);
    if (lvl) say(lvl.repairedInFiles ? "Your files are still there. Go on with: npx still-up start"
      : `A new machine begins this level again${lvl.night ? ", and it is another night: not the same things are wrong" : ""}. Your files are kept. Start it with: npx still-up start`);
  },

  // The page is only loaded when somebody wants it
  web: async () => (await import("./web.mjs")).main(),
  app: async () => (await import("./web.mjs")).main({ window: true }),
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
  every.filter(l => l.side && !l.night).forEach(line);
  console.log(`\n${bold("Night shift: for agents, and for people who are still up")}\n${dim("Small, and different each time. Knowing the commands is not enough here.")}\n`);
  every.filter(l => l.night).forEach(line);
  console.log(`\n${dim(wrap("The folders named \"spoilers\" in this package have the answers. Play first, read later."))}`);
  console.log(`\n${help}\n`);
}

export async function main([command, ...rest]) {
  try {
    if (command === undefined) return await overview();
    if (["help", "--help", "-h"].includes(command)) return console.log(help);
    const name = command.replace(/^--(?=(web|app)$)/, "");
    if (!Object.hasOwn(commands, name)) throw new Problem(`There is no command "${command}".\n${help}`);
    return await commands[name](rest);
  } catch (error) {
    if (error instanceof Nothing) return say(error.message);
    if (!(error instanceof Problem)) throw error;
    console.error(error.message);
    return 1;
  }
}
