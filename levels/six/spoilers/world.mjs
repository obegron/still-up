// SPOILERS. The nights of the level six. The same number always gives the same night
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dice } from "../../../lib/dice.mjs";

export const NEW = { south: "fd42:7464:6f63:1::1", north: "fd42:7464:6f63:1::2" }, OLD = { south: "10.0.2.15", north: "10.0.2.16" }, OFFICES = ["south", "north"];
export const FAULTS = ["listen", "icmp", "wall", "address"];
// Two things are wrong, each of them at one of the offices
export function night(seed) { const roll = dice(seed); return roll.some(FAULTS, 2).map(fault => ({ fault, at: roll.pick(OFFICES) })); }

// Addresses as numbers of 128 bits, and the many ways to write them
export const network = (address, bits) => address >> BigInt(128 - bits) << BigInt(128 - bits);
const groups = address => Array.from({ length: 8 }, (_, i) => Number(address >> BigInt(112 - 16 * i) & 0xffffn));
export function spell(address, roll) {
  const all = groups(address), hex = all.map(g => g.toString(16)), way = roll.upTo(5);
  if (way === 0) return hex.map(g => g.padStart(4, "0")).join(":").toUpperCase();
  if (way === 1) return hex.join(":");
  const dotted = [all[6] >> 8, all[6] & 255, all[7] >> 8, all[7] & 255].join("."), words = way === 2 ? [...hex.slice(0, 6), dotted] : hex;
  // The longest row of zeros becomes ::
  let best = [0, 0]; for (let i = 0; i < words.length; i++) { let n = 0; while (words[i + n] === "0") n++; if (n > best[1]) best = [i, n]; }
  const text = best[1] > 1 ? `${words.slice(0, best[0]).join(":")}::${words.slice(best[0] + best[1]).join(":")}` : words.join(":");
  return way === 3 ? text.toUpperCase() : text;
}
export const four = address => [24, 16, 8, 0].map(by => address >>> by & 255).join(".");
export function spellFour(address, roll) { const way = roll.upTo(4), high = (address >>> 16).toString(16), low = (address & 0xffff).toString(16); return way === 0 ? `::ffff:${four(address)}` : way === 1 ? `::FFFF:${high}:${low}`.toUpperCase() : way === 2 ? `0:0:0:0:0:ffff:${four(address)}` : four(address); }
export const BOOK = 0x20010db8n << 96n;   // 2001:db8::/32 is for examples, and belongs to nobody
export const anywhere = (roll, bits) => { let n = 0n; for (let i = 0; i < 4; i++) n = n << 32n | BigInt(Math.floor(roll.next() * 2 ** 32)); return n & (1n << BigInt(bits)) - 1n; };
export function partners(seed) {
  const roll = dice(seed ^ 0x9a7), name = roll.some(["Harbour Cinema", "Vik Planetarium", "Blomst", "Hamre Ferry", "The Museum", "Midnight Pancakes"], 5), sizes = [roll.pick([42, 45]), 48, roll.pick([50, 53, 55]), roll.pick([57, 61])];
  // Each in a part of its own
  const six = sizes.map((bits, i) => ({ name: name[i], bits, start: network(BOOK | BigInt(i + 1) << 92n | anywhere(roll, 92), bits) }));
  return { six, old: { name: name[4], bits: 26, start: (0xc6336400 | roll.pick([64, 128])) >>> 0 }, roll };
}
export function make(dir, seed = 1) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  const write = (name, text) => fs.writeFileSync(path.join(dir, name), text), json = (name, what) => write(name, JSON.stringify(what, null, 2) + "\n"), now = night(seed), is = (fault, office) => now.some(n => n.fault === fault && n.at === office), roll = dice(seed ^ 0x51);
  // The address of an office is wrong in the book that the other one uses
  json("addresses.json", Object.fromEntries(OFFICES.map(o => [o, { new: is("address", o) ? NEW[o].replace(/::(\d)$/, (_, d) => roll.pick([`:0:${d}`, `::${d}0`, `::1${d}`])) : NEW[o], old: OLD[o] }])));
  for (const o of OFFICES) json(`${o}.json`, { listen: is("listen", o) ? "0.0.0.0" : "::", cashbox: "::" });
  const { six, old, roll: more } = partners(seed);
  json("partners.json", [...six.map(p => ({ name: p.name, network: `${spell(p.start, more)}/${p.bits}` })), { name: old.name, network: `${four(old.start)}/${old.bits}` }]);
  const part = o => [
    ...is("icmp", o) ? ["  # Ping is allowed, as somebody always asks. The rest of ICMP is only for the curious", "  ip6tables -A INPUT -p ipv6-icmp --icmpv6-type echo-request -j ACCEPT", "  ip6tables -A INPUT -p ipv6-icmp --icmpv6-type echo-reply -j ACCEPT", "  ip6tables -A INPUT -p ipv6-icmp -j DROP"] : [],
    ...is("wall", o) ? ["  # Parcels come from the other office only", `  ip6tables -A INPUT -p tcp --dport 7000 ! -i lo ! -s ${NEW[o]} -j DROP`] : [],
  ];
  const [south, north] = OFFICES.map(part);
  write("network.sh", `#!/bin/sh
# The network of the Night Post, by Cron. system.sh calls it at each start, with the name of the office: south or north

# The wall for the old addresses. Port 7000 is for parcels. 7001 to 7099 are ours, and nobody else's business
iptables -N WALL 2>/dev/null; iptables -F WALL
iptables -A WALL -i lo -j RETURN
iptables -A WALL -p tcp --dport 7001:7099 -j DROP
iptables -C INPUT -j WALL 2>/dev/null || iptables -I INPUT -j WALL

# The new addresses. The wall for them is the one above, it has been good since 1994
ip6tables -P INPUT ACCEPT; ip6tables -F INPUT
case "$1" in
south)
${(south.length ? south : ["  # nothing special here"]).join("\n")}
  ;;
north)
${(north.length ? north : ["  # nothing special here"]).join("\n")}
  ;;
esac
exit 0
`);
}
