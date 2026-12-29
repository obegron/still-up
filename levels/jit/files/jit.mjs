// Mr. Jit. He never does anything before it is needed. What is asked for often, he learns by heart
import { redis } from "./redis.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms));
console.log("Mr. Jit is here. What is it? Is it needed NOW?");
while (true) {
  try {
    const [, job] = await redis("BLPOP", "learn", 0), { n, to, text } = JSON.parse(job), waiting = await redis("LLEN", "learn");
    if (waiting > 20) {
      console.log(`${waiting} more are waiting! No time to learn number ${n} in ${to}`);
      await sleep(250);
      continue;
    }
    const answer = await fetch("http://translator:8000/careful", { method: "POST", body: JSON.stringify({ text, to }) });
    await redis("SET", `heart:${n}:${to}`, await answer.text());
    console.log(`Number ${n} in ${to}: I know it by heart now`);
  } catch (error) { console.log("Hm.", error.message); await sleep(1000); }
}
