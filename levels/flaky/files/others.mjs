// Other customers, who order all the time, and all have a coupon from the newspaper
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
const order = body => new Promise((done, failed) => http.request({ host: "127.0.0.1", port: 3000, method: "POST", path: "/orders", agent: false }, answer => answer.resume().on("end", done)).on("error", failed).end(JSON.stringify(body)));
async function one(n) {
  for (;;) {
    const from = performance.now();
    try { await order({ customer: `other-${n}`, flower: "daisies", coupon: "SPRING" }); } catch { /* not open yet */ }
    await sleep(Math.max(100, performance.now() - from));   // half of the time, so that a slow computer has time for others, too
  }
}
await Promise.all([1, 2].map(one));
