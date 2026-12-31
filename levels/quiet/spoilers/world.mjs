// SPOILERS. The nights of the level quiet. The same number always gives the same night
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dice } from "../../../lib/dice.mjs";

export const LAMPS = ["copy", "tide", "pier-3", "key", "pump-2"], EVENING = "2027-11-24 21:00", NIGHT = "2027-11-25 02:40", BAD = { fog: 60, light: 0, radio: 7 }, SENSORS = ["fog", "light", "radio", "water"];
const TURNED = { fog: { below: 20 }, light: { below: 7 }, radio: { above: 30 }, water: { below: -10 } };   // what Pip calls a little less strict
// All five lamps are red in each night. Two of them mean something, the other three must be left alone. And one that is green is dead
export function night(seed) {
  const roll = dice(seed), real = roll.some(LAMPS, 2), silent = roll.pick(Object.keys(BAD)), old = roll.pick(["kelp", "herring", "seagull", "anchor"]), word = `${roll.pick(["lobster", "mussel", "driftwood", "barnacle"])}-${roll.between(11, 99)}`;
  const other = roll.pick(SENSORS.filter(name => name !== silent));
  return {
    real, silent, turned: { name: other, to: TURNED[other] }, word, oldWord: `${old}-${roll.between(11, 99)}`, correction: roll.between(12, 38), calmPier: roll.pick(["other day", "taken back", "other pier"]),
    sea: { fog: roll.between(30, 90) * 100, light: roll.between(94, 100), radio: roll.upTo(3), water: roll.between(4, 7) },
    cellar: real.includes("pump-2") ? { level: 135, comes: 28 } : { level: 196, comes: 17 },
  };
}
export const sum = word => crypto.createHash("sha256").update(word).digest("hex");

export function notices(seed) {
  const { real, word, calmPier } = night(seed), roll = dice(seed ^ 0x4e07), isReal = real.includes("pier-3");
  const ferry = (day, pier) => `The freight ferry on ${day} at 06:10 comes to pier ${pier}, winter or not. The gate has to be open from five o'clock on. It may be open all night.`, thursday = "Thursday, 25 November,";
  const list = [
    ["1 November", "Pier 3 is closed until the end of February. There is ice on the planks, and nobody looks after them. The gate stays shut: whoever finds it open walks on it."],
    ["9 November", `The big crane is painted. Do not lean on it.`],
    ["17 November", "Pier 5 has a new lamp. It hums. That is how it is."],
    ["22 November", isReal || calmPier === "taken back" ? ferry(thursday, 3) : calmPier === "other day" ? ferry("Thursday, 2 December,", 3) : ferry(thursday, 4)],
    ["23 November", `The weather service has a new word for us since this morning: ${word}. The old one does not work any more.`],
    ["23 November", roll.pick(["The archive is copied as a whole this week, as each year. That takes most of a night.", "Once a year, the whole archive is copied, and not only what is new. This week it is that time again. It takes most of a night."])],
    ["24 November", !isReal && calmPier === "taken back" ? "The freight ferry goes to Vik tomorrow, and not to us. What I have written about it on Monday does not count any more." : roll.pick(["Somebody has fed the seagulls again. I know who it was.", "The coffee machine in the office is broken. This is not a small thing."])],
  ];
  return `# Notices of the captain\n\n${list.map(([day, text], i) => `**No. ${41 + i}, ${day}.** ${text}`).join("\n\n")}\n`;
}
export function make(dir, seed = 1) {
  const { real, word, oldWord, correction } = night(seed), write = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true });
  write("NOTICES.md", notices(seed));
  write("keys.conf", `# The word that the weather service wants to hear from us\nword=${real.includes("key") ? oldWord : word}\n`);
  write("tide.conf", `# What the tide in our harbour is higher than the table of the coast says, in cm. Measured again on 24 November\ncorrection=${correction}${real.includes("tide") ? " cm" : ""}\n`);
}
