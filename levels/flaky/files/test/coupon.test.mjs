import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { call, customer } from "./help.mjs";

const left = async () => (await call("GET", "/coupons?code=SPRING")).body.left_over;

test("coupon: an order with a coupon counts it down", async () => {
  const before = await left();
  await call("POST", "/orders", { customer: customer(), flower: "roses", coupon: "SPRING" });
  await sleep(1000);
  assert.equal(await left(), before - 1);
});
