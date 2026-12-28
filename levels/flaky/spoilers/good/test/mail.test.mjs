// SPOILERS
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { call, customer } from "./help.mjs";

test("mail: each order gets one mail", async () => {
  const me = customer(), ids = [], mails = async () => (await call("GET", `/mails?customer=${me}`)).body.map(mail => mail.order_id).sort((a, b) => a - b);
  for (let i = 0; i < 3; i++) ids.push((await call("POST", "/orders", { customer: me, flower: "tulips" })).body.id);
  for (let i = 0; i < 150 && (await mails()).length < 3; i++) await sleep(200);   // a slow computer is not a fault. This ends as soon as all are there
  await sleep(500); assert.deepEqual(await mails(), ids);
});
