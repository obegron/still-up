// SPOILERS for level six
import fs from "node:fs";
import { failed } from "./player.mjs";
import { NEW, night } from "../levels/six/spoilers/world.mjs";

const good = name => fs.readFileSync(new URL(`../levels/six/spoilers/good/${name}`, import.meta.url), "utf8");
const find = (...faults) => { for (let seed = 1 + Math.floor(Math.random() * 1e6); ; seed++) if (faults.every(f => night(seed).some(n => n.fault === f))) return seed; };
async function begin(p, ...faults) { const seed = find(...faults); p.env.STILL_UP_SEED = String(seed); console.log(`     ${p.dir.split("/").at(-2)}: night ${seed}, ${night(seed).map(n => `${n.fault} in the ${n.at}`).join(", ")}`); await p.expect("start", ["start", "six", "--dir", p.dir], 0, /^(?![^]*Not everything answers)[^]*1 of 3: It works, doesn't it\?/); return night(seed); }
const system = async p => { for (const on of [1, 2]) await p.sh("sh system.sh", on); };
// One fault, repaired where it is
function repair(p, { fault, at }) {
  if (fault === "listen") p.edit(`${at}.json`, ["0.0.0.0", "::"]);
  if (fault === "address") { const book = JSON.parse(p.read("addresses.json")); book[at].new = NEW[at]; p.write("addresses.json", JSON.stringify(book)); }
  if (fault === "icmp") p.write("network.sh", p.read("network.sh").replace(/^.*ipv6-icmp -j DROP\n/m, ""));
  if (fault === "wall") p.write("network.sh", p.read("network.sh").replace(` ! -s ${NEW[at]} `, ` ! -s ${NEW[at === "south" ? "north" : "south"]} `));
}
const NONE = /parcels did not arrive/;

export async function right(p) {   // one after the other
  const [one, two] = await begin(p, "icmp", "wall"); await p.expect("nothing done", ["check"], 1, NONE);
  repair(p, one); await system(p); await p.expect("half of it", ["check"], 1, NONE);
  repair(p, two); await system(p); await p.expect("traffic", ["check"], 0, /in both directions, and an hour later too.*2 of 3/);
  await p.expect("the old doorman", ["check"], 1, /household|address/i);
  const says = async word => { if (!new RegExp(`counter: [0-9a-f:.]+: ${word}`, "i").test((await p.sh("docker logs office", 1)).out)) failed(`right: the log does not tell to whom the doorman has said ${word}`); };
  await says("yes");   // the old one hardly ever says no
  p.write("doorman.mjs", good("doorman.mjs")); await p.expect("door", ["check"], 0, /18 quintillion.*3 of 3/); await says("yes"); await says("no");
  await p.expect("a hole", ["check"], 1, /read the cash box of the (south|north), by way of its new address/);
  p.edit("network.sh", ["ip6tables -F INPUT\n", "ip6tables -F INPUT\nip6tables -A INPUT -i lo -j ACCEPT\nip6tables -A INPUT -p tcp --dport 7001:7099 -j DROP\n"]);
  await p.expect("wall", ["check"], 0, /06:00:00.*Level solved/);
}
export async function other(p) {   // a wall that is closed, and open only where it must be
  const faults = await begin(p, "listen", "address"); await p.expect("nothing done", ["check"], 1, NONE);
  repair(p, faults[0]); await system(p); await p.expect(`only ${faults[1].fault} is left`, ["check"], 1, NONE);
  repair(p, faults[1]); await system(p); await p.expect("traffic", ["check"], 0, /2 of 3/);
  p.write("doorman.mjs", good("doorman.mjs")); await p.expect("door", ["check"], 0, /3 of 3/);
  p.write("network.sh", `${p.read("network.sh").replace("exit 0\n", "")}
ip6tables -F INPUT; ip6tables -A INPUT -i lo -j ACCEPT; ip6tables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
ip6tables -A INPUT -p ipv6-icmp -j ACCEPT; ip6tables -A INPUT -p tcp -m multiport --dports 7000,8050 -j ACCEPT; ip6tables -P INPUT DROP
`);
  await p.expect("closed", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // what only seems to help
  const faults = await begin(p, "icmp", "address"), icmp = faults.find(f => f.fault === "icmp"), side = icmp.at === "south" ? 1 : 2;
  repair(p, faults.find(f => f.fault === "address")); await system(p);
  await p.sh(`ip6tables -F INPUT`, side); await p.sh(`ping -6 -c 1 -W 2 ${NEW.north}`, 1); await p.sh("sh network.sh south", 1); await p.sh("sh network.sh north", 2);
  await p.expect("the neighbour is only remembered", ["check"], 1, NONE);
  await p.sh("ip6tables -F INPUT", 1); await p.sh("ip6tables -F INPUT", 2); await p.expect("by hand is enough for now", ["check"], 0, /2 of 3/);
  const doorman = good("doorman.mjs");
  p.write("doorman.mjs", doorman.replace("old ?? groups.slice(0, 4)", "old ?? groups")); await p.expect("each address by itself", ["check"], 1, /One household, with a new address for each parcel: 9 of 9/);
  p.write("doorman.mjs", doorman.replace("groups.slice(0, 4)", "groups.slice(0, 3)")); await p.expect("too large a household", ["check"], 1, /next door/);
  p.write("doorman.mjs", doorman.replace("Number(bits)", "Math.floor(bits / 4) * 4")); await p.expect("only whole digits", ["check"], 1, /outside of the network/);
  p.write("doorman.mjs", doorman); await p.expect("door", ["check"], 0, /3 of 3/);
  await p.expect("the power cut takes it back", ["check"], 1, /cash box.*new address|did not arrive/);
  repair(p, icmp); p.write("network.sh", p.read("network.sh").replace("exit 0\n", "ip6tables -A INPUT ! -i lo -p tcp --dport 7001 -j DROP\nexit 0\n")); await p.expect("only the cash box", ["check"], 1, /at port 7009.*new address/);
  p.write("network.sh", "#!/bin/sh\nfor w in iptables ip6tables; do $w -P INPUT ACCEPT; $w -F WALL 2>/dev/null; $w -N WALL 2>/dev/null; $w -A WALL -p tcp --dport 7001:7099 -j DROP; $w -C INPUT -j WALL || $w -I INPUT -j WALL; done\n"); await p.expect("closed for Nox, too", ["check"], 1, /Nox cannot read the cash box/);
  p.write("network.sh", good("network.sh")); await p.expect("and yet", ["check"], 0, /Level solved/);
}
// Somebody removes the old address, and with it the way by which the game comes in. Single commands still get in, and can put it back.
// A new machine goes on with the same night, too
export async function locked(p) {
  const faults = await begin(p, "listen", "address"); delete p.env.STILL_UP_SEED;
  repair(p, faults[0]); await system(p); const mine = ["network.sh", "addresses.json", "partners.json", "south.json", "north.json"], before = mine.map(p.read);
  const { out } = await p.sh("ip addr flush dev eth0 scope global", 2), repairs = /ip link set eth0 up; ip addr replace [^"\n]*/.exec(out)?.[0]; if (!repairs) failed(`locked: nothing says how to repair it\n${out}`);
  await p.expect("one command gets in", ["run", "2", "echo in"], 0, /no longer has the address.* in\s*$/);
  await p.expect("the check, too", ["check"], 1, NONE);
  await p.sh(repairs, 2); await p.expect("as before", ["run", "2", "echo in"], 0, /^(?!.*no longer)[^]*in\s*$/);
  await p.sh("ip addr flush dev eth0 scope global", 2);
  await p.expect("stop", ["stop"], 0, /Go on with: npx still-up start/);
  await p.expect("start again", ["start", "six"], 0, /1 of 3/);
  if (mine.some((f, i) => p.read(f) !== before[i])) failed("locked: the files are not the same as before");
  await p.expect("in again", ["run", "2", "echo in"], 0, /^in/);
  await p.expect(`only ${faults[1].fault} is left`, ["check"], 1, NONE);
  repair(p, faults[1]); await system(p); await p.expect("traffic", ["check"], 0, /2 of 3/);
  await p.expect("stop at the second task", ["stop"], 0, /Go on with/); await p.expect("and go on there", ["start"], 0, /2 of 3/);
}
