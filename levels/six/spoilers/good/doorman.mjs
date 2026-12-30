// The doorman at the counter. He knows the partners, who may hand in as much as they like. Everybody else gets five parcels a night.
// That is for a household: one address of the old kind (IPv4), or a whole /64 of the new ones, which every home gets (IPv6)
import fs from "node:fs";
import net from "node:net";

const MOST = 5, partners = new net.BlockList(), seen = new Map();
for (const { network } of JSON.parse(fs.readFileSync(new URL("partners.json", import.meta.url), "utf8"))) { const [start, bits] = network.split("/"); partners.addSubnet(start, Number(bits), net.isIPv4(start) ? "ipv4" : "ipv6"); }

// Always the same text for the same address: an old one with dots, or eight groups
function plain(address) {
  if (net.isIPv4(address)) return { old: address };
  const [left, right] = new URL(`http://[${address}]/`).hostname.slice(1, -1).split("::").map(part => part.split(":").filter(Boolean)), groups = right ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  if (groups.slice(0, 5).every(g => g === "0") && groups[5] === "ffff") return { old: groups.slice(6).flatMap(g => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255]).join(".") };
  return { groups };
}
export function may(sender) {
  const { old, groups } = plain(sender);
  if (old ? partners.check(old, "ipv4") : partners.check(groups.join(":"), "ipv6")) return true;
  const household = old ?? groups.slice(0, 4).join(":");
  seen.set(household, (seen.get(household) ?? 0) + 1);
  return seen.get(household) <= MOST;
}
