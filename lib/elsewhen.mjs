// For checks: do something at other times, and then put back the clock and the player's files, as if nothing had happened.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { restore } from "./files.mjs";

// `work` gets a function that sets the clock, which never goes back behind the time that it is in the game.
// The container `sleeps` is paused meanwhile, so that it does not see other times. `after` is a command that tidies up.
export async function elsewhen({ vm, dir, sleeps, after }, work) {
  const text = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-")), copy = path.join(temp, "copy");
  fs.cpSync(dir, copy, { recursive: true });
  await vm.exec(`docker pause ${sleeps}`);
  const from = Number((await vm.mustExec("date -u +%s")).trim()) * 1000, real = Date.now();
  try { return await work(async time => vm.clock(text(Math.max(Date.parse(`${time}Z`), from)))); }
  finally {
    restore(copy, dir, path.join(temp, "changed"));
    await vm.clock(text(from + Date.now() - real));
    await vm.exec(`${after}; docker unpause ${sleeps}`);
    fs.rmSync(temp, { recursive: true });
  }
}
