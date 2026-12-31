// When is the lamp of fog, light, radio or water red? The limits are in board.json.
//   name   "fog"
//   last   what it has reported last: { value: 1800, at: 1795574400000 }   at is a time as Date.now() gives it
//   now    the time now, in the same way
// Gives a text if the lamp is red, and nothing if it is green
import fs from "node:fs";

const limits = JSON.parse(fs.readFileSync(new URL("board.json", import.meta.url), "utf8"));

export function look(name, last, now) {
  const { below = -Infinity, above = Infinity, unit, red, quiet } = limits[name];
  if (quiet) return;   // while somebody works on it
  if (last.value < below || last.value > above) return `${red} ${last.value} ${unit}`;
}
