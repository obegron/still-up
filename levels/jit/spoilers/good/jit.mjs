// SPOILERS
// Mr. Jit. He never does anything before it is needed. What is asked for often, he learns by heart
import { redis } from "./redis.mjs";

const sleep = ms => new Promise(done => setTimeout(done, ms));
console.log("Mr. Jit is here. What is it? Is it needed NOW?");
while (true) {
  try {
    const [, job] = await redis("BLPOP", "learn", 0), { n, to, text, name } = JSON.parse(job);
    // To learn is what makes the line shorter. But not twice
    if (await redis("EXISTS", `heart:${name}`)) continue;
    const answer = await fetch("http://translator:8000/careful", { method: "POST", body: JSON.stringify({ text, to }) });
    await redis("SET", `heart:${name}`, await answer.text());
    console.log(`Number ${n} in ${to}: I know it by heart now`);
  } catch (error) { console.log("Hm.", error.message); await sleep(1000); }
}
