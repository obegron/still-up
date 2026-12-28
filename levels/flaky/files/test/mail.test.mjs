import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { call, customer } from "./help.mjs";

test("mail: an order gets one mail", async () => {
  const me = customer(), { body: { id } } = await call("POST", "/orders", { customer: me, flower: "tulips" });
  await sleep(2000);   // was 500, and then 1000
  assert.deepEqual((await call("GET", `/mails?customer=${me}`)).body, [{ order_id: id }]);
});
