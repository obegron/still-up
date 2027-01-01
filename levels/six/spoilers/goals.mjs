// SPOILERS. The story, the hints and the checks of level six. Play it first.
import { dice } from "../../../lib/dice.mjs";
import { BOOK, NEW, OFFICES, OLD, anywhere, four, network, partners, spell, spellFour } from "./world.mjs";
export { make } from "./world.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms)), quote = text => `'${String(text).replaceAll("'", "'\\''")}'`;
const ON = { south: 1, north: 2 }, both = work => Promise.all(OFFICES.map(work)), chance = () => dice(Math.floor(Math.random() * 2 ** 32));
const on = office => ({ on: ON[office] }), otherOf = office => office === "south" ? "north" : "south";
const isOpen = (vm, office) => vm.exec("for i in $(seq 80); do curl -s -m 5 -o /dev/null http://127.0.0.1:8050/status && exit 0; sleep 0.5; done; exit 1", on(office)).then(r => r.code === 0);
const status = async (vm, office) => { try { return JSON.parse((await vm.exec("curl -s -m 10 http://127.0.0.1:8050/status", on(office))).out); } catch { return undefined; } };

export const before = vm => vm.mustExec("sh system.sh", { on: 2 });
export const ready = async vm => (await both(o => isOpen(vm, o))).every(Boolean);
// Some parcels of the evening, so that the offices have something to tell
export const after = vm => both(o => vm.mustExec(`for i in 1 2 3; do curl -s -o /dev/null -H "x-sender: 192.0.2.$i" -d '{"to":"${otherOf(o)}"}' http://127.0.0.1:8050/parcel; done`, on(o)));

// Six o'clock: between the offices, nothing goes by way of the old addresses any more. What was given out is taken back afterwards
const cut = vm => both(o => vm.mustExec(`iptables -I INPUT -p tcp -s ${OLD[otherOf(o)]} --dport 7000 -j REJECT --reject-with tcp-reset`, on(o)));
const uncut = vm => both(o => vm.exec(`while iptables -D INPUT -p tcp -s ${OLD[otherOf(o)]} --dport 7000 -j REJECT --reject-with tcp-reset 2>/dev/null; do :; done`, on(o)));
// The machines forget what they have learned about their neighbours, as they do by themselves after a while
const forget = vm => both(o => vm.exec("ip -6 neigh flush dev eth0", on(o)));

// Sends parcels from both offices, and gives those that do not arrive: { south: 3, north: 0 }
async function send(vm, many) {
  const sent = Object.fromEntries(await both(async o => {
    const senders = Array.from({ length: many }, () => spell(BOOK | 0xfn << 92n | anywhere(chance(), 92), chance()));   // from many households
    const { out } = await vm.exec("sh", { ...on(o), input: senders.map(s => `curl -s -m 30 -H 'x-sender: ${s}' -d '{"to":"${otherOf(o)}"}' http://127.0.0.1:8050/parcel\n`).join("") });
    return [o, [...out.matchAll(/"number":\s*"([^"]+)"/g)].map(m => m[1])];
  }));
  const lost = { south: many - sent.south.length, north: many - sent.north.length };
  await both(async o => {   // parcels of o arrive in the other office. It counts tries, and not seconds
    for (let quiet = 0, left = Infinity; ;) {
      const [here, there] = [await status(vm, o), await status(vm, otherOf(o))], missing = sent[o].filter(n => !there?.arrived?.some(a => a.number === n)).length;
      if (!missing) return;
      if (missing < left) { left = missing; quiet = 0; } else quiet++;
      if (here?.waiting && here.tries >= 4 || quiet > 40) { lost[o] += missing; return; }
      await sleep(1000);
    }
  });
  return lost;
}
const lines = (lost, many, why) => OFFICES.filter(o => lost[o]).map(o => `${why} From the ${o} to the ${otherOf(o)}, ${lost[o]} of ${many} parcels did not arrive.`);
async function traffic(vm, tell) {
  if (!(await both(o => isOpen(vm, o))).every(Boolean)) return ["The counter of one of the offices does not answer."];
  try {
    await cut(vm); await forget(vm); tell?.("The old addresses are gone. Eight parcels in each direction");
    const wrong = lines(await send(vm, 8), 8, "We have taken the old addresses away, as it will be at six."); if (wrong.length) return wrong;
    tell?.("An hour later: eight more"); await forget(vm);
    return lines(await send(vm, 8), 8, "At first, all was well without the old addresses. An hour later, it was not.");
  } finally { await uncut(vm); }
}

// Who may hand in how much. Each case: what customers do, how many of them may be let in, and what it was
export function customers(seed, roll) {
  const { six, old } = partners(seed), home = () => network(BOOK | 0xfn << 92n | anywhere(roll, 92), 64), inside = (start, bits) => start | anywhere(roll, 128 - bits), some = (n, make) => Array.from({ length: n }, make), cases = [];
  const say = (what, senders, may) => cases.push({ what, senders, may });
  const flat = home(), next = flat ^ 1n << 64n, person = inside(home(), 64), oldHome = 0xcb007100 + roll.between(1, 120), oldNext = oldHome + 1;
  say("One household, with a new address for each parcel", some(9, () => spell(inside(flat, 64), roll)), 5);
  say("The household next door to it, which has a /64 of its own", some(7, () => spell(inside(next, 64), roll)), 5);
  say("One customer with one address, that was written in several ways", some(8, () => spell(person, roll)), 5);
  say("A customer with an address of the old kind, that was written in several ways", some(8, () => spellFour(oldHome, roll)), 5);
  say("The neighbour, with the next address of the old kind", some(6, () => spellFour(oldNext, roll)), 5);
  for (const p of six) {
    const theirs = some(2, () => inside(p.start, p.bits)); say(`Our partner ${p.name}`, some(14, (_, i) => spell(theirs[i % 2], roll)), 14);
    say(`A household just outside of the network of ${p.name}`, some(7, (_, i) => i).map(() => spell(inside(network((p.start ^ 1n << BigInt(128 - p.bits)) | (1n << BigInt(128 - p.bits)) - 1n, 64), 64), roll)), 5);
  }
  say(`Our partner ${old.name}`, some(14, (_, i) => spellFour(old.start + 5 + i % 2, roll)), 14);
  say(`Somebody just outside of the network of ${old.name}`, some(7, () => spellFour(old.start + 64, roll)), 5);
  return cases;
}
async function door(vm, seed) {
  if (!await isOpen(vm, "south")) return ["The counter in the south does not answer."];
  await vm.mustExec("docker restart -t 3 office >/dev/null", { on: 1 }); if (!await isOpen(vm, "south")) return ["The counter in the south does not answer any more."];   // a new night: he has seen nobody yet
  const cases = customers(seed, chance());
  const { out } = await vm.exec("sh", { on: 1, input: cases.flatMap(({ senders }, i) => senders.map(s => `curl -s -m 30 -o /dev/null -w '${i} %{http_code}\\n' -H ${quote(`x-sender: ${s}`)} -d '{"to":"south"}' http://127.0.0.1:8050/parcel\n`)).join("") });
  const got = cases.map(() => ({ in: 0, out: 0, other: 0 })); for (const [, i, code] of out.matchAll(/^(\d+) (\d+)$/gm)) got[i][code === "202" ? "in" : code === "429" ? "out" : "other"]++;
  return cases.flatMap(({ what, senders, may }, i) => got[i].in === may && got[i].out === senders.length - may ? [] : [got[i].in + got[i].out < senders.length ? `${what}: ${senders.length} parcels, and for ${senders.length - got[i].in - got[i].out} of them the counter said neither yes nor no.` : `${what}: ${got[i].in} of ${senders.length} parcels were taken, and it should be ${may}.`]).slice(0, 3);
}

// A power cut: the machines have forgotten their walls, and start as always, with system.sh
async function powerCut(vm) {
  await both(o => vm.exec("docker stop -t 3 office >/dev/null 2>&1; ip6tables -P INPUT ACCEPT; ip6tables -F; ip6tables -X; iptables -F WALL; ip6tables -t raw -F; ip6tables -t mangle -F", on(o)));
  await both(o => vm.exec("sh system.sh", on(o)));
}
const TEST = "still-up-listener", PORTS = [7009, 7042];
async function wall(vm) {
  const listen = `for (const p of [${PORTS}]) require("http").createServer((q, r) => r.end("hello")).listen(p, "::")`;
  try {
    await both(o => vm.mustExec(`docker rm -f ${TEST} >/dev/null 2>&1; docker run -d --init --name ${TEST} --network host node:24-alpine node -e ${quote(listen)} >/dev/null; for i in $(seq 120); do ss -lnt | grep -q ":${PORTS[1]} " && exit 0; sleep 0.5; done; exit 1`, on(o)));   // not by asking it: the wall may be closed for the machine itself
    const asks = async (from, host, port) => (await vm.exec(`curl -g -s -m 5 -o /dev/null http://${host.includes(":") ? `[${host}]` : host}:${port}/`, on(from))).code === 0, found = [];
    await both(async o => {
      const from = otherOf(o);
      if (!await asks(o, "::1", 7001) && !await asks(o, "127.0.0.1", 7001)) found.push(`In the ${o}, Nox cannot read the cash box any more, on the machine itself.`);
      for (const [host, kind] of [[NEW[o], "new"], [OLD[o], "old"]]) {
        const open = await Promise.all([7001, ...PORTS].map(port => asks(from, host, port)));
        if (open[0]) found.push(`From the ${from}, we have read the cash box of the ${o}, by way of its ${kind} address.`);
        for (const [i, port] of PORTS.entries()) if (open[i + 1]) { found.push(`In the ${o}, somebody has started a little program for themselves at port ${port}. From the ${from}, everybody can use it, by way of the ${kind} address.`); break; }
      }
    });
    return found;
  } finally { await both(o => vm.exec(`docker rm -f ${TEST} >/dev/null 2>&1`, on(o))); }
}
async function six({ vm, seed, tell }) {
  tell?.("A power cut in both offices"); await powerCut(vm);
  if (!(await both(o => isOpen(vm, o))).every(Boolean)) return ["After a power cut and  sh system.sh, one of the offices does not open again."];
  tell?.("Somebody tries the doors"); const holes = await wall(vm); if (holes.length) return holes.slice(0, 4);
  const wrong = await traffic(vm, tell); if (wrong.length) return wrong;
  tell?.("The customers of the night"); return door(vm, seed);
}

export const goals = [
  {
    id: "traffic", title: "It works, doesn't it?",
    message: `Thursday, 02:40. The Night Post has two offices, one in the south and one in the north. It brings parcels from one to the other until the morning. The people sleep. The agents don't.

NOX, on call every night: The old addresses were too expensive. At six o'clock, we give them back. After that, there are only the new ones. Cron has prepared everything.

CRON, who has been here for longer than anybody: Last Thursday, 06:00:00. I have switched both offices over to IPv6. On Monday I have pinged them. Both have answered. Not one parcel was lost since then.

NOX: That is all true. I have looked.

MOTH, very quietly: Then why does something blink each time?`,
    expressions: {
      "NOX: That is all true": "worried",
      "CRON, who has been": "proud",
      "MOTH, very quietly": "worried",
    },
    goal: `At six, the two offices can only reach each other by way of their new addresses. Make sure that parcels arrive then, in both directions, and not only in the first hour.

The south is machine 1, and the north is machine 2:  npx still-up shell  and  npx still-up shell 2.  Both have the same folder. network.sh is Cron's, office.mjs is the program, and after a change  sh system.sh  goes on each machine where it matters. A parcel is  curl -d '{"to":"north"}' http://127.0.0.1:8050/parcel,  and  curl http://127.0.0.1:8050/status  tells what has arrived.

We will take the old addresses away for a moment, and send parcels. If you want to try that yourself: this game reaches the machines by way of the old addresses, too. So close them only for the other office. If you remove them, a shell does not get in any more. Single commands still do, with  npx still-up run 2 "COMMAND" , and they say what is missing, so that you can put it back. Or  npx still-up stop  and  npx still-up start  go on with your files, in the same night.`,
    hints: [
      "No parcel was lost, and still nothing may be right. Which way do they take?  docker logs office  on both machines tells it.",
      "Go along the way, in one direction at a time. Is the address in addresses.json the one that  ip -6 addr show eth0  has on the other machine? Does somebody listen there:  ss -lnt ? A  *:7000  is for both kinds, and  0.0.0.0:7000  only for the old ones. Does anything get through:  nc -w 3 ADDRESS 7000 ? And what does the wall do:  ip6tables -L INPUT -v -n ?",
      "tcpdump -n -i eth0 ip6  on the one machine, while the other one asks, shows what arrives and what is answered. \"neighbor solicitation\" is the question \"who has this address?\". In IPv4, ARP does that. In IPv6, it is ICMP.",
      "Whoever drops all of ICMP in IPv6 except ping cannot be found any more, as soon as the neighbours have forgotten the way:  ip -6 neigh  shows FAILED. So let  -p ipv6-icmp  in. If there is a rule for port 7000, look whose address is in it: the sender is the other office.",
    ],
    async check({ vm, tell }) { const wrong = await traffic(vm, tell); return wrong.length ? { wrong } : { right: "All of them, in both directions, and an hour later too. Cron: \"As I have said.\" Moth has stopped looking at the lamp." }; },
  },
  {
    id: "door", title: "Everybody is new here",
    message: `MOTH: There is another lamp. In the south, at the counter.

NOX: That is the doorman. Everybody may hand in five parcels a night. It keeps the queue short.

MOTH: Somebody has handed in 4,000. And each time, the doorman said: good evening, I have not seen you before.

CRON: Impossible. One customer, one address. That is how it is.

NOX: And one of our partners has called. Partners may bring as much as they like. The doorman has sent them home.`,
    expressions: {
      "NOX: And one of our partners": "frustrated",
      "MOTH: Somebody has": "worried",
      "CRON: Impossible.": "frustrated",
    },
    goal: `doorman.mjs must do what is written at its top. Partners may hand in as much as they like, everybody else five parcels a night, for each household: that is one address of the old kind, or a /64 of the new ones.

partners.json has their networks, and is right as it is. The exchange writes the address of the sender into x-sender, in whatever way it likes: one and the same address can be written in many ways. Try it with  curl -H 'x-sender: 2001:db8::7' -d '{"to":"south"}' http://127.0.0.1:8050/parcel  : 202 is yes, and 429 is no.

We restart the counter in the south and send it many customers.  docker logs office  there shows who came, and what the doorman said.`,
    hints: [
      "2001:db8::7,  2001:DB8:0:0:0:0:0:7  and  2001:0db8::0.0.0.7  are the same address. And  ::ffff:192.0.2.1  is the old address 192.0.2.1 in new clothes. What does the doorman compare?",
      "An address is a number: 32 bits for the old ones, 128 for the new ones. /45 means that the first 45 bits are the same, and these do not end where a colon is. So comparing the beginnings of texts cannot work.",
      "Node has something for the partners:  new net.BlockList(),  addSubnet(\"2001:db8::\", 45, \"ipv6\")  and  check(address, \"ipv6\").  For the household, turn the address into one certain form first, for example eight groups of numbers, and take the first four as its name.",
      "new URL(`http://[${address}]/`).hostname  gives the short form of any new address, always the same one, and  ::ffff:192.0.2.1  becomes  [::ffff:c000:201]. From there, fill the :: with zeros, and you have eight groups. If the first five are 0 and the sixth is ffff, the last two are an old address.",
    ],
    async check({ vm, seed }) { const wrong = await door(vm, seed); return wrong.length ? { wrong } : { right: "The partners are in, and the household with 18 quintillion addresses has handed in five parcels. The doorman: \"Good evening. Again.\"" }; },
  },
  {
    id: "wall", title: "At six",
    message: `05:41.

MOTH: One last lamp. It is not blinking. It is just on.

NOX: Where?

MOTH: At the cash box. From the outside.

CRON: Impossible! There is a wall. Nobody comes to 7001. I have built it myself, in 1994, and it has never had a hole.

NOX: That is true as well. I have looked at every stone.

CRON: At six, I press the button. Not a second later.`,
    expressions: {
      "NOX: Where?": "shocked", "NOX: That is true as well": "worried",
      "MOTH: One last lamp": "worried",
      "CRON: Impossible!": "shocked",
      "CRON: At six": "proud",
    },
    goal: `Before Cron presses the button, all of it must be right at the same time, on both machines:

The parcels arrive by way of the new addresses alone, and the doorman does his work. Ports 7001 to 7099 are ours: nobody gets to the cash box from another machine, and not to anything that somebody may start there tomorrow. That goes for the old and the new addresses. On the machine itself, Nox can still read the cash box:  curl http://127.0.0.1:7001/.

And it must last: we begin with a power cut. After it, the walls of the machines are empty, and each one only runs  sh system.sh.`,
    hints: [
      "Which wall has Cron built? Look at the first word of each line in network.sh. Then ask for the cash box from the other machine, once with the old address, and once with the new one:  curl -g 'http://[ADDRESS]:7001/'",
      "iptables is for the old addresses, and ip6tables for the new ones. They know nothing of each other. A program that listens at  ::  is open for both.",
      "In network.sh, for both offices: let in what comes from  -i lo,  then close  -p tcp --dport 7001:7099  with ip6tables, too. If you would rather close everything and open only what is needed: do not forget -p ipv6-icmp, port 7000, and the answers to your own questions (-m conntrack --ctstate ESTABLISHED,RELATED).",
    ],
    async check(all) { const wrong = await six(all); return wrong.length ? { wrong } : { right: "06:00:00. Cron has pressed the button. Nothing has happened, and that is the best that can happen at six o'clock." }; },
  },
];

export const end = `06:00:01.

CRON: As I have said. Everything was prepared.

NOX: You have said that you have pinged them. That they have answered. That no parcel was lost. That there is a wall without a hole. All of it was true.

CRON: Thank you.

NOX: That was not...

MOTH: No more lamps. It is beautiful.

What happened: the program tried the new way first, and took the old one when that did not work. It did so for each parcel, for a week, and wrote it down each time. Nobody read it, as nothing was lost. A way out that works too well hides that the front door is locked. The ping was true on Monday, and said nothing about parcels.

To take with you: when you replace something, take the old one away for a moment, before you must. IPv6 is not IPv4 with longer numbers: ICMP is a part of how it works, and not only for the curious. One household has more addresses than all of IPv4, so count networks, and compare addresses as numbers and not as texts. And each kind has a wall of its own. If the one in front is perfect, look whether there is a second door.`;
export const endExpressions = {
  "NOX: You have said": "frustrated", "NOX: That was not": "shocked",
  "CRON: As I have said": "proud",
  "CRON: Thank you.": "proud",
  "MOTH: No more lamps": "happy",
};
