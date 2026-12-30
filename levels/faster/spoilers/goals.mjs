// SPOILERS. The story, the hints and the checks of level faster. Play it first.
// No verdict looks at a clock: ports, connections and memory are counted, and they run out on any computer.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const original = name => fs.readFileSync(fileURLToPath(new URL(`../files/${name}`, import.meta.url)), "utf8");
// The town: a network namespace with a cable to the server. In it are the spectators, and the chess federation
const FEDERATION = `import asyncio, json, socket, time
seen = {}   # who has said something, and when
class Boards(asyncio.DatagramProtocol):
    def connection_made(self, transport): self.transport = transport
    def datagram_received(self, data, who): seen[(data.decode(), who)] = time.monotonic(); self.transport.sendto(b"thanks", who)
async def ask(reader, writer):
    count = {}
    for (name, who), last in list(seen.items()):
        if time.monotonic() - last < 8: count[name] = count.get(name, 0) + 1
    writer.write((json.dumps(count) + "\\n").encode()); await writer.drain(); writer.close()
async def main():
    line = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); line.setsockopt(socket.SOL_SOCKET, 33, 1 << 22)   # SO_RCVBUFFORCE: the usual buffer has room for 237 boards, and all 350 can speak in the same moment
    line.bind(("0.0.0.0", 8000)); line.setblocking(False); await asyncio.get_running_loop().create_datagram_endpoint(Boards, sock=line); await asyncio.start_server(ask, "0.0.0.0", 8001); await asyncio.sleep(1e9)
asyncio.run(main())
`;
export async function prepare(vm) {
  await vm.mustExec(`apk add --no-cache python3 || exit 1; cat > /usr/local/lib/federation.py
ip netns add town; ip link add town type veth peer name eth0 netns town
ip addr add 198.51.100.1/24 dev town; ip link set town up
ip netns exec town sh -c 'ip link set lo up; ip link set eth0 up; ip addr add 198.51.100.2/24 dev eth0'
for t in time_wait fin_wait close_wait last_ack close; do sysctl -q -w net.netfilter.nf_conntrack_tcp_timeout_$t=3; done
ip netns exec town setsid python3 /usr/local/lib/federation.py </dev/null >/dev/null 2>&1 &
sleep 1`, { input: FEDERATION });
  await vm.mustExec(DEFAULTS);
}
// What an ordinary server has when it starts
const DEFAULTS = `sysctl -q -w kernel.randomize_va_space=2 net.core.somaxconn=4096 net.ipv4.ip_forward=1 net.ipv4.ip_local_port_range='32768 60999' net.ipv4.tcp_fin_timeout=60 net.ipv4.tcp_tw_reuse=2 net.netfilter.nf_conntrack_max=65536 vm.dirty_ratio=20 vm.max_map_count=65530 vm.overcommit_memory=0 vm.overcommit_ratio=50 vm.swappiness=60`;

async function evening(vm) {   // our own copy, as the player can have changed theirs
  const { out, err } = await vm.exec("ip netns exec town python3 - json", { input: original("evening.py") });
  try { return JSON.parse(out); } catch { throw new Error(`The town does not work: ${err || out}`); }
}
async function boot(vm) {
  await vm.mustExec(DEFAULTS);
  const { code, err, out } = await vm.exec("sh system.sh");
  if (code) return [`We started the server again, and system.sh ended with the exit code ${code}. ${(err || out).trim().split("\n").at(-1).slice(0, 200)}`];
  await vm.answers(8300);   // system.sh waits as well, but it can have been changed
  const down = (await vm.exec("for i in $(seq 60); do [ -n \"$(docker logs boards 2>&1)\" ] && [ -n \"$(docker logs relay 2>&1)\" ] && break; sleep 1; done; for n in web redis boards relay; do [ \"$(docker inspect -f '{{.State.Running}}' $n 2>/dev/null)\" = true ] || echo $n; done")).out.trim();
  return down ? [`We started the server again, and this does not run: ${down.replace(/\n/g, ", ")}. \`docker logs\` can say why.`] : [];
}
function complaints(e, relay) {
  if (!e.door) return ["We started the server again. Somebody in the town wanted to open the website, and waited, and gave up. On the server itself, it opens."];
  return [
    ...e.moves < 2 ? ["A player entered a move, and some seconds later another one. The website said: Your move could not be entered."] : [],
    ...e.boards < 200 ? [`Only ${e.boards} of the 200 boards are connected to the federation.`] : [],
    ...relay && e.relay < 150 ? [`Of the 150 boards of the youth tournament, ${e.relay} are connected.`] : [],
    ...e.spectators < 600 ? [`600 people wanted to watch at the same time, and ${600 - e.spectators} of them saw nothing.`] : [],
  ];
}

export const FAULTS = { door: "net.ipv4.ip_forward", moves: "vm.overcommit_memory", boards: "net.ipv4.ip_local_port_range", spectators: "net.netfilter.nf_conntrack_max" };
export function lines(dir) {
  let text; try { text = fs.readFileSync(path.join(dir, "lines.txt"), "utf8"); } catch { return ["There is no file lines.txt yet."]; }
  const said = Object.fromEntries(text.toLowerCase().split("\n").map(line => line.trim().split(/[\s:=,;]+/)).filter(words => words.length > 1).map(([who, what]) => [who, what.replaceAll("/", ".")])), wrong = [];
  for (const [who, key] of Object.entries(FAULTS)) {
    if (!said[who]) wrong.push(`In lines.txt there is no line that begins with ${who}.`);
    else if (who === "moves" && said[who] === "vm.overcommit_ratio") wrong.push("moves: warm! That line only says how much. Another one makes it count.");
    else if (said[who] !== key) wrong.push(`${who}: ${said[who]} is not the one. If you take only that line away, the trouble stays.`);
  }
  return wrong;
}

export const goals = [
  {
    id: "lines", title: "Twice as fast",
    message: `The chess club of Halden has one server, 350 boards and a great evening before it. Thursday 22 April, 18:05.

AGNES: Olav! In two hours the tournament begins, and nobody can open the website.

OLAV: Impossible. I have made the server twice as fast yesterday! I found it on the internet. Fifteen lines, and sixteen thousand people like it.

AGNES: What do they do?

OLAV: They make it faster.

AGNES: Each of them. What does each of them do?

OLAV: ...it says "enjoy".`,
    expressions: { "AGNES: Olav!": "frustrated", "AGNES: Each of": "frustrated", "OLAV: Impossible": "proud", "OLAV: ...it says": "worried" },
    goal: `Olav's lines are in 99-fast.conf, and system.sh loads them when the server starts.  sh evening.sh  plays a tournament evening, and shows four troubles that the server did not have before. Find for each one the line that causes it, and write the four into the file lines.txt:

  door        net.ipv4.something      nobody in the town can open the website
  moves       ...                     moves cannot be entered
  boards      ...                     not all of the 200 boards reach the federation
  spectators  ...                     not all of the 600 people can watch

You can try whatever you like: a setting is changed at once with  sysctl -w name=value , and  sh system.sh  starts everything again. The youth tournament (relay) comes later.`,
    hints: [
      "One trouble can hide another one. As long as the door is closed, nobody sees the moves and the spectators. Which line is about sending packets on, from one network to another? The website lives in a container, and that is another network. Try  sysctl -w net.ipv4.ip_forward=1",
      "Programs tell what hurts them:  docker logs web ,  docker logs redis ,  docker logs boards . And the kernel does, too:  dmesg | tail",
      "Redis saves by making a copy of itself, and needs the memory twice, but only on paper. Which line makes the kernel count paper?  And each board needs a port of its own on the server. How many are there from 60000 to 60050?",
      "dmesg says \"nf_conntrack: table full, dropping packet\". That is the list of all connections that the kernel follows. 50 boards, 100 of the youth and 600 spectators are more than it may have.",
    ],
    check({ dir }) {
      const wrong = lines(dir);
      return wrong.length ? { wrong } : { right: "Four troubles, four lines. Olav has written a comment under the blog. It was deleted after a minute." };
    },
  },
  {
    id: "evening", title: "Before eight o'clock",
    message: `OLAV: So we take those four out, and keep the other eleven?

AGNES: I would take out what we do not understand.

OLAV: Then the file is empty.

AGNES: It is ten past seven.`,
    expressions: { "OLAV: So we take": "worried", "OLAV: Then the file": "worried" },
    goal: `Repair it, so that it also holds after a power cut: the machine starts with the ordinary settings of Linux, and then comes system.sh. What you only did with sysctl -w is gone by then. So the repair must be in the files, 99-fast.conf or system.sh.

Then the evening comes: the website opens in the town, moves are entered and saved, all 200 boards are connected, and 600 people watch at the same time.`,
    hints: [
      "The ordinary settings are good for all four. So what is not in the file does no harm.",
      "Take the four lines out of 99-fast.conf, or put a # before them. Then  sh system.sh  and  sh evening.sh . But what you have tried before with sysctl -w is still set, and can deceive you. With  npx still-up reset  you get a fresh machine, but also your old files, so keep a copy.",
      "Instead of taking them out, you can also write the ordinary values:  net.ipv4.ip_forward = 1 ,  vm.overcommit_memory = 0 ,  net.ipv4.ip_local_port_range = 32768 60999 ,  net.netfilter.nf_conntrack_max = 65536",
    ],
    async check({ vm }) {
      const down = await boot(vm); if (down.length) return { wrong: down };
      const wrong = complaints(await evening(vm), false);
      return wrong.length ? { wrong } : { right: "It is two minutes to eight. 600 people are watching, and somebody has opened with e4." };
    },
  },
  {
    id: "engine", title: "The engine, and the youth",
    message: `AGNES: The evening was wonderful! Two small things are left. The youth had 150 boards, and the federation got not even a hundred of them.

OLAV: I know that one! More ports. I have even done it, in system.sh. And in the file, too. It does not help.

AGNES: And the new engine does not start. It wants something from the kernel.

OLAV: And this time I am not to look on the internet?

AGNES: This time you look at the server.`,
    expressions: { "AGNES: The evening": "happy", "AGNES: This time": "frustrated", "OLAV: I know": "proud", "OLAV: And this time": "worried" },
    goal: `Three things, and all must hold after a power cut as well:

- all 150 boards of the youth tournament (the container relay) are connected to the federation
- the chess engine starts, and goes on running:  sh engine.sh
- what is still in 99-fast.conf is in order. The kernel takes each line without an error, and none of them makes it easier to break into the server:  sysctl -p 99-fast.conf

And the evening still works, of course.`,
    hints: [
      "Some settings exist once for the whole machine, and others once for each network. A container has a network of its own. Compare:  sysctl net.ipv4.ip_local_port_range  and  docker exec relay cat /proc/sys/net/ipv4/ip_local_port_range",
      "In system.sh, relay gets its own range with --sysctl. How many ports are there from 40000 to 40099? The ordinary ones, without that option, are 28232.",
      "The engine says exactly what it needs. This setting is one for the whole machine, so docker run --sysctl refuses it, and it belongs into 99-fast.conf:  vm.max_map_count = 262144  Olav's line has the ordinary value.",
      "sysctl -p shows an error for the lines that this kernel does not know. One has not existed since 2017. And kernel.randomize_va_space = 0 puts every program at the same place in memory each time, which is a present for burglars. 2 is the ordinary value.",
    ],
    async check({ vm }) {
      const down = await boot(vm); if (down.length) return { wrong: down };
      const wrong = [], { code, err } = await vm.exec("[ ! -f 99-fast.conf ] || sysctl -p 99-fast.conf >/dev/null");
      if (code) wrong.push(`The kernel does not take every line of 99-fast.conf: ${err.trim().split("\n").filter(line => /sysctl/.test(line))[0]?.slice(0, 160) ?? `exit code ${code}`}`);
      if ((await vm.exec("cat /proc/sys/kernel/randomize_va_space")).out.trim() !== "2") wrong.push("One of the settings makes it easier to break into the server, and into the containers: each program finds its memory at the same address each time.");
      const engine = await vm.exec("sh engine.sh >/dev/null 2>&1; sleep 2; docker inspect -f '{{.State.Running}} {{.RestartCount}}' engine; docker logs engine 2>&1 | tail -n 1; docker rm -f engine >/dev/null 2>&1");
      if (!engine.out.startsWith("true 0")) wrong.push(`The chess engine does not run. It said: ${engine.out.trim().split("\n").at(-1).slice(0, 160)}`);
      wrong.push(...complaints(await evening(vm), true));
      return wrong.length ? { wrong } : { right: "The youth is connected, all 150. And the engine says that Olav's opening was a mistake." };
    },
  },
];

export const end = `OLAV: I have measured it now. Before, and after. It is exactly as fast as it was before I began.

AGNES: Good. That is what we want.

What happened: a list of settings from the internet, without a word about what they are for. Four of them take away something of which one never thinks: the way between two networks, memory that exists only on paper, port numbers, and the list of connections. None of it shows on an empty server. Some lines did nothing at all, one was the ordinary value, and one has not existed for years. All errors went to /dev/null.

To take with you: the kernel has good values already. Whoever changes one should be able to say what hurt before, and measure whether it is gone. When something breaks, take back one line at a time, and remember that one trouble can hide another. Read the settings where the program lives: many belong to a network, and a container has its own, which you set with docker run --sysctl. The rest are for the whole machine, and reach every container at once.`;
export const endExpressions = { "AGNES: Good.": "happy", "OLAV: I have measured": "worried" };
