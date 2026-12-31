import fs from "node:fs";
const limits = JSON.parse(fs.readFileSync(new URL("board.json", import.meta.url), "utf8")), usual = { fog: 5, light: 5, radio: 5, water: 360 };   // minutes
export function look(name, last, now) {
  const { below = -Infinity, above = Infinity, unit, red } = limits[name];
  if (!Number.isFinite(last?.value)) return "has reported something that is not a number";
  if (now - last.at > 3 * usual[name] * 60000) return "nothing heard for a long time";
  if (last.value < below || last.value > above) return `${red} ${last.value} ${unit}`;
}
