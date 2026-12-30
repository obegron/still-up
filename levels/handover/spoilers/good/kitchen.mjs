// A cook. There are two of them, but only one stove: one cooks, and the other one waits, to take over when the first one goes
import { randomBytes } from "node:crypto";
import { redis } from "./redis.mjs";

const me = `${process.env.COOK}/${randomBytes(3).toString("hex")}`, sleep = ms => new Promise(done => setTimeout(done, ms));
let leaving = false, told; process.on("SIGTERM", () => { leaving = true; });
const say = text => { if (text !== told) console.log(`${new Date().toISOString().slice(11, 19)} ${told = text}`); };

async function cook() {
  const text = await redis("LINDEX", "orders", 0);
  if (!text) return sleep(200);
  const { number, many } = JSON.parse(text);
  if (!Number.isInteger(many) || many < 1) { console.log(`order ${number}: put aside`); await redis("MULTI"); await redis("LPOP", "orders"); await redis("RPUSH", "aside", text); await redis("EXEC"); return; }
  await sleep(250);
  await redis("MULTI"); await redis("LPOP", "orders"); await redis("RPUSH", "made", text); await redis("EXEC");
}

console.log(`I am ${me}`);
while (!leaving) {
  if (await redis("SET", "stove", me, "NX") !== "OK") { say(`${await redis("GET", "stove")} is at the stove. I wait`); await sleep(400); continue; }
  try { say("I am at the stove"); while (!leaving) await cook(); }
  catch (error) { say(`I give up, somebody else may try: ${error.message}`); }
  finally { await redis("DEL", "stove"); }
  if (!leaving) await sleep(1000);
}
process.exit();
