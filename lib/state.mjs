// What has to survive between two commands: which level is played, where, and how far the player is.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const home = process.env.STILL_UP_HOME || path.join(os.homedir(), ".still-up");
export const file = path.join(home, "state.json");

export function load() {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return { levels: {} }; throw error; }
}
export function save(state) {
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(file + ".new", JSON.stringify(state, null, 2) + "\n");
  fs.renameSync(file + ".new", file);
}
