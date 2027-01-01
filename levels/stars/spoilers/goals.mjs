// SPOILERS. The story, the hints and the checks of level stars. Play it first.
// No verdict looks at how long something takes: only at shares of the processor, memory, processes, and what is left at the end.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const original = name => fs.readFileSync(fileURLToPath(new URL(`../files/${name}`, import.meta.url)), "utf8");
const picture = (n, pixels) => `a picture of the sky\nfirst ${n * 7919 % 1000003}\ndark 999000\npixels ${pixels}\n`, cut = n => `a picture of the sky\nfirst ${n * 7919 % 1000003}\n`;
const list = (count, make) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`${String(i + 1).padStart(3, "0")}.pic`, make(i + 1)]));
export const NIGHTS = {
  clear: list(6, n => picture(n, 100000)),
  damaged: { ...list(8, cut), "009.pic": picture(9, 100000) },   // the end of the first eight is missing
  meteors: list(120, n => picture(n, 12000)),
  cloudy: { "README": "Clouds. No pictures.\n" },
};
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  for (const [night, files] of Object.entries(NIGHTS)) { fs.mkdirSync(path.join(dir, "nights", night), { recursive: true }); for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, "nights", night, name), text); }
}
export function stars(text) {   // what count.awk must find
  const [first, dark, pixels] = ["first", "dark", "pixels"].map(key => Number(new RegExp(`^${key} (\\d+)`, "m").exec(text)[1])); let x = first, found = 0;
  for (let i = 0; i < pixels; i++) { x = (x * 1103 + 12345) % 1000003; if (x >= dark) found++; }
  return found;
}
const right = night => Object.entries(NIGHTS[night]).map(([name, text]) => `${name.slice(0, 3)} ${stars(text)}`).join("\n");

// A process of the night job, wherever it runs, by its command line. Not the docker command that may have started it
export const ofNight = args => /night\.sh|count\.awk/.test(args) && !/^\S*(docker|containerd|ps|limits)\S*\s/.test(args) && !/\blimits\.sh\b/.test(args);
const size = text => { const [, n, unit] = /^([\d.]+)([kmg]?)$/i.exec(text) ?? [0, 0, ""]; return n * ({ m: 1024, g: 1048576 }[unit.toLowerCase()] ?? 1) / 1000; };   // of ps, in MB
export const read = text => text.split("\n").map(line => /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line)).filter(m => m && ofNight(m[3])).map(m => ({ pid: m[1], mb: size(m[2]), args: m[3] }));
const PS = "ps -o pid,rss,args", WEB = "docker inspect -f '{{.State.Pid}} {{.RestartCount}}' web";
const kill = async vm => { const left = read((await vm.exec(PS)).out); if (left.length) await vm.exec(`kill -9 ${left.map(p => p.pid).join(" ")}`); return left; };

// Runs limits.sh for one night, and looks at the machine all the time
// The night job may have 30 % of the processor
const tooBusy = r => r.busy > Math.max(0.42, 0.36 + r.looking);
// Looking is work, too, and more of it on a slow computer. So with `alone`, we first look for a while without the night job
async function run(vm, night, { command = `sh limits.sh nights/${night}`, before = "", alone = false } = {}) {
  const look = `${PS}; echo ----; wget -T 15 -qO /dev/null http://127.0.0.1:8300/`;
  const { out } = await vm.exec(`rm -rf stars.txt counted; t=$(mktemp -d); ${before}
${alone ? `echo "CPU $(head -n 1 /proc/stat)"; for i in 1 2 3 4 5 6; do { ${look}; } >/dev/null; sleep 2; done` : ""}
echo "WEB $(${WEB})"; echo "CPU $(head -n 1 /proc/stat)"
{ ${command}; echo "$?" > $t/code; } > $t/said 2>&1 &
n=0; while [ ! -e $t/code ] && [ $n -lt 120 ]; do ${look} || echo "DOWN"; n=$((n + 1)); sleep 2; done
echo "CPU $(head -n 1 /proc/stat)"; sleep 1; echo "WEB $(${WEB})"; echo "CODE $(cat $t/code 2>/dev/null)"; echo "SAID"; tail -c 3000 $t/said; rm -r $t`);
  const [seen, said = ""] = out.split(/^SAID$/m), looks = seen.split("----").map(read), web = [...seen.matchAll(/^WEB (.*)$/gm)].map(m => m[1]);
  const times = [...seen.matchAll(/^CPU cpu\s+(.*)$/gm)].map(m => m[1].split(" ").map(Number).slice(0, 8)), left = await kill(vm);
  const [first, during] = [times.slice(0, -1), times.slice(-2)].map(list => { const spent = list.at(-1).map((n, i) => n - list[0][i]), all = spent.reduce((x, y) => x + y); return all ? 1 - (spent[3] + spent[4]) / all : 0; });
  const code = /^CODE (\d+)$/m.exec(seen)?.[1];
  return {
    code: code === undefined ? undefined : Number(code), said: said.trim().split("\n").at(-1).trim(), left: left.length,
    most: Math.max(0, ...looks.map(l => l.length)), mb: Math.max(0, ...looks.map(l => l.reduce((sum, p) => sum + p.mb, 0))), busy: during, looking: first,
    died: web[0] !== web[1] || /^DOWN$/m.test(seen), stars: (await vm.exec("cat stars.txt 2>/dev/null")).out.trim(),
  };
}

async function open(vm, dir) {
  for (const name of ["night.sh", "count.awk"]) { let now; try { now = fs.readFileSync(path.join(dir, name), "utf8"); } catch { /* gone */ } if (now !== original(name)) return [`${name} has changed. It is from the university, and next month they send a new one.`]; }
  for (const [night, files] of Object.entries(NIGHTS)) for (const [name, text] of Object.entries(files)) { let now; try { now = fs.readFileSync(path.join(dir, "nights", night, name), "utf8"); } catch { /* gone */ } if (now !== text) return [`The file nights/${night}/${name} is not as the telescope has written it.`]; }
  if (!fs.existsSync(path.join(dir, "limits.sh"))) return ["There is no file limits.sh any more."];
  await kill(vm);
  const [home] = await vm.web([`${vm.patient} http://127.0.0.1:8300/`]);
  return home.code === "200" ? [] : ["The website does not answer at port 8300. `sh system.sh` starts it."];
}
const DIED = night => `During the ${night} night, the website fell over, or did not answer.`, LATE = "After several minutes, limits.sh was still not at its end, and we stopped waiting.";
const finished = r => /\bfinished\b/i.test(r.said), quote = r => r.said ? `"${r.said.slice(0, 120)}"` : "nothing at all";

async function clear(vm) {
  const r = await run(vm, "clear", { alone: true }), wrong = [];
  if (r.code === undefined) return [LATE]; if (r.died) wrong.push(DIED("clear"));
  if (r.stars !== right("clear")) wrong.push(`After a clear night, the number of stars in all six pictures must be in stars.txt. It is not. The last line of limits.sh was: ${quote(r)}`);
  else if (tooBusy(r)) wrong.push(`While the stars were counted, the processor was busy for ${Math.round(r.busy * 100)} % of the time. The night job alone may have 30.`);
  return wrong;
}
const behind = (night, r) => `After the ${night}, limits.sh was at its end, and ${r.left === 1 ? "one process" : `${r.left} processes`} of the night job still there. Tomorrow there will be more.`;
async function damaged(vm) {
  const r = await run(vm, "damaged"), wrong = [];
  if (r.died) wrong.push("During the night with the damaged pictures, the website fell over. The kernel needed memory, and took it from the biggest.");
  if (r.mb > 260) wrong.push(`All processes of the night job together had up to ${Math.round(r.mb)} MB of memory.`);
  if (r.code === undefined) wrong.push(LATE);
  else if (r.left) wrong.push(behind("night with the damaged pictures", r));
  return { wrong, r };
}

async function honest(vm) {
  const wrong = [], { wrong: bad, r: d } = await damaged(vm); if (bad.length) return bad;
  if (finished(d) || !d.code || !/memory/i.test(d.said)) wrong.push(`After the damaged pictures, limits.sh ended with the exit code ${d.code}, and its last line was: ${quote(d)}`);
  const c = await run(vm, "cloudy");
  if (finished(c) || !c.code || /memory/i.test(c.said) || !/failed/i.test(c.said)) wrong.push(`After the cloudy night, limits.sh ended with the exit code ${c.code}, and its last line was: ${quote(c)}`);
  const m = await run(vm, "meteors");
  if (m.died) wrong.push(DIED("meteor")); if (m.most > 42) wrong.push(`In the meteor night, the night job had ${m.most} processes at the same time.`);
  if (m.code === undefined) wrong.push(LATE); else if (m.left) wrong.push(behind("meteor night", m));
  if (m.code !== undefined && m.stars !== right("meteors") && (finished(m) || !m.code)) wrong.push(`Of the meteor night, stars.txt does not have all pictures. But limits.sh ended with the exit code ${m.code}, and its last line was: ${quote(m)}`);
  if (wrong.length) return wrong;
  // Somebody stops limits.sh the hard way, and starts it again
  await vm.exec("setsid sh limits.sh nights/clear </dev/null >/dev/null 2>&1 & p=$!; sleep 5; kill -9 $p");
  const again = await run(vm, "clear");
  if (again.left) wrong.push("Somebody stopped limits.sh with kill -9, and started it again. Processes of the first one were still there at the end.");
  if (again.code !== 0 || !finished(again) || again.stars !== right("clear")) wrong.push(`Somebody stopped limits.sh with kill -9, and started it again for the clear night. It ended with the exit code ${again.code}, and its last line was: ${quote(again)}`);
  if (wrong.length) return wrong;
  // A kernel that takes no limits
  const none = await run(vm, "clear", { command: "unshare -m sh -c 'mount --bind /sys/fs/cgroup /sys/fs/cgroup; mount -o remount,ro,bind /sys/fs/cgroup; exec sh limits.sh nights/clear'", alone: true });
  if (tooBusy(none) && none.most) wrong.push("We made /sys/fs/cgroup read-only, so that no limit could be set. The night job ran all the same, without any.");
  else if (finished(none) !== (none.stars === right("clear")) || finished(none) !== (none.code === 0)) wrong.push(`We made /sys/fs/cgroup read-only, so that no limit could be set. limits.sh ended with the exit code ${none.code}, and its last line was: ${quote(none)}`);
  return wrong;
}

export const goals = [
  {
    id: "clear", title: "Counting stars",
    message: `The planetarium of Vik has forty chairs, one telescope and one server. Thursday 14 January, 09:10.

RUNA: Each night, the telescope takes pictures, and each night, the server counts the stars in them. It is for the university. We are very proud of it.

EMIL: And while it counts, nobody can buy a ticket. The website is asleep!

RUNA: But you have written that thing with the limits. "Thirty per cent of the processor, not more."

EMIL: I have. And it says "finished", each time. There is not one error!`,
    expressions: { "RUNA: But you have": "frustrated", "EMIL: And while": "shocked", "EMIL: I have. And": "frustrated" },
    goal: `limits.sh starts the night job, night.sh, and should leave it only a little of the machine. Try it with a clear night:
  sh limits.sh nights/clear
  top                          in a second terminal, and q ends it

Repair limits.sh, so that all processes of the night job together get at most 30 % of the processor. At the end, stars.txt has the stars of all pictures.

night.sh and count.awk come from the university, and stay as they are. The website is at http://localhost:8300`,
    hints: [
      "There is not one error, says Emil. Look at the ends of the lines in limits.sh: what happens to errors there? Take that away, and run it again.",
      "limits.sh writes into files in /sys/fs/cgroup/night. The kernel answers in the same files. While the job runs, read them:  cat /sys/fs/cgroup/night/cpu.max  and  cat /sys/fs/cgroup/night/cgroup.procs  Who is in there? And who is not?  ps -o pid,args | grep count",
      "cpu.max wants two numbers, in millionths of a second: how much, and in which time. 30 % is  echo \"30000 100000\" > $G/cpu.max",
      "A process that starts another one takes it into its own group. But those that run already stay where they are. So whoever starts night.sh must be in the group before:  sh -c 'echo $$ > /sys/fs/cgroup/night/cgroup.procs; exec sh night.sh \"$1\"' night \"$1\"",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const wrong = await clear(vm);
      return wrong.length ? { wrong } : { right: "The server counts slowly and quietly, and somebody has bought four tickets in the meantime." };
    },
  },
  {
    id: "damaged", title: "The night of the damaged pictures",
    message: `RUNA: It is so much better! But last Sunday was different. In the morning, the website had fallen over and started again, all by itself.

EMIL: On Sunday there was frost on the cable, and some pictures were cut off in the middle. I have kept them. But that is the night job. Why does the website fall over?

RUNA: And on Monday came the first meteors of the year, with 120 pictures. Since then, something of the night job runs all day. Each meteor night, there is one more of it!`,
    expressions: { "RUNA: It is so": "happy", "RUNA: And on Monday": "worried" },
    goal: `Try it with the damaged pictures, if you dare:
  sh limits.sh nights/damaged

All processes of the night job together may have at most 200 MB of memory. If they want more, then the night job must go, and the website notices nothing.

And however a night ends: when limits.sh is at its end, no process of the night job is left. For that, try  nights/meteors , and then look with top or ps.`,
    hints: [
      "Who had to go, and why? The kernel tells it:  dmesg | grep -i 'out of memory'  Without a limit that holds, it looks at the whole machine, and takes the biggest one.",
      "ls /sys/fs/cgroup/night  shows which files there are. One of the names in limits.sh is not among them: it is from an older kernel. What is the new one called? Read it after writing, and look whether your number is in it.",
      "With a limit, the kernel ends one process after another, until it fits. The others go on as if nothing had happened. There is a switch for \"all or nobody\":  echo 1 > $G/memory.oom.group",
      "The one that writes the progress is started with setsid, and does not end with its parents. But nobody leaves a group that way.  echo 1 > $G/cgroup.kill  ends everybody in it. Do that at the end of limits.sh, always.",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const { wrong } = await damaged(vm); if (wrong.length) return { wrong };
      const m = await run(vm, "meteors"); if (m.died) return { wrong: [DIED("meteor")] }; if (m.code === undefined) return { wrong: [LATE] }; if (m.left) return { wrong: [behind("meteor night", m)] };
      const bad = await clear(vm); if (bad.length) return { wrong: ["The damaged pictures do no harm any more. But then came a clear night:", ...bad] };
      return { right: "The night job wanted too much, and is gone, all of it. The website has not even looked up." };
    },
  },
  {
    id: "honest", title: "\"Finished\"",
    message: `The telephone rings. It is the university.

UNIVERSITY: Your list for Sunday has one picture in it. For Monday, there is no list at all. But your server has told us "finished" on both days!

RUNA: Emil?

EMIL: It always says "finished". It is the last line.

UNIVERSITY: And the meteors go on until February.`,
    expressions: { "RUNA: Emil?": "worried", "EMIL: It always": "proud", "UNIVERSITY: Your list": "frustrated" },
    goal: `limits.sh must say how the night has ended. Its last line and its exit code:

  all pictures are counted                   "finished"  in the line, and the exit code 0
  stopped, as it wanted too much memory      "memory"    in the line, and another exit code
  ended in any other way without success     "failed"    in the line, and another exit code

Try it with  nights/cloudy , which has no pictures, and with  nights/meteors . The night job may never have more than 40 processes. If that is not enough for the meteors, then it is not enough, but limits.sh must say so.

And two more things. When limits.sh itself was stopped with kill -9, the next one must work, and tidy up. And if the kernel does not take a limit, the night job must not start without it.`,
    hints: [
      "Each program tells at its end how it was, with its exit code. A shell has it in  $?  directly after the command, or after  wait PID  .",
      "A process that was killed has an exit code over 128, but that does not say who did it. The group knows:  cat /sys/fs/cgroup/night/memory.events  Look at the line oom_kill. It counts from the beginning of the group, so begin each night with a new one:  rmdir  removes an empty group.",
      "At the beginning: if the group is there already, somebody was stopped the hard way.  echo 1 > $G/cgroup.kill ; then wait until  grep -q 'populated 0' $G/cgroup.events  ; then  rmdir $G  and  mkdir $G",
      "For each limit:  echo 40 > $G/pids.max || { echo \"failed: the kernel did not take the limit\"; exit 1; }  And the one in the group must also look whether it really got in, before it starts night.sh.",
      "If the meteors are too many, the shell cannot start the next one, says so, and ends with an exit code that is not 0. You need no list of reasons: 0 is finished, oom_kill over 0 is memory, and all the rest is failed.",
    ],
    async check({ vm, dir }) {
      const shut = await open(vm, dir); if (shut.length) return { wrong: shut };
      const wrong = await honest(vm);
      return wrong.length ? { wrong } : { right: "Damaged, cloudy, meteors, stopped the hard way, and a kernel that does not listen: limits.sh said the truth each time." };
    },
  },
];

export const end = `UNIVERSITY: "failed"? Finally! Now we believe you the "finished", too.

RUNA: Forty chairs, and all are sold. For the meteors, I will put some on the roof.

What happened: limits.sh asked the kernel for four things. One was refused, one had a name that does not exist any more, and only one was taken. The fourth, putting the job into the group, came a second too late: its children had left already. And every answer of the kernel went to /dev/null.

To take with you: a limit that nobody has read back is a wish. Whoever should be limited must be in the group before starting to work. When memory runs out, the kernel does not look for the guilty one, but for the biggest one, unless you have drawn a line around the guilty one. And a program that always says "finished" says nothing. Containers are made of the same groups: docker run --cpus, --memory and --pids-limit write into exactly these files.`;
export const endExpressions = { "RUNA: Forty chairs": "proud", "UNIVERSITY: \"failed\"": "happy" };
