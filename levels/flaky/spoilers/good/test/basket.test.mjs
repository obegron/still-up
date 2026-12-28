import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { call, customer } from "./help.mjs";

test("basket: a customer with a coupon can order", async () => {
  await sleep(Math.random() * 3000);   // looks at the flowers first
  const { status } = await call("POST", "/orders", { customer: customer(), flower: "lilies", coupon: "SPRING" });
  assert.equal(status, 200);
});
