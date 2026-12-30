// The doorman at the counter. He knows the partners, who may hand in as much as they like. Everybody else gets five parcels a night.
// That is for a household: one address of the old kind (IPv4), or a whole /64 of the new ones, which every home gets (IPv6)
import fs from "node:fs";

const MOST = 5, partners = JSON.parse(fs.readFileSync(new URL("partners.json", import.meta.url), "utf8")), seen = new Map();
const beginning = network => network.split("/")[0].replace(/(::|\.0)$/, "");

export function may(sender) {
  if (partners.some(({ network }) => sender.startsWith(beginning(network)))) return true;
  seen.set(sender, (seen.get(sender) ?? 0) + 1);
  return seen.get(sender) <= MOST;
}
