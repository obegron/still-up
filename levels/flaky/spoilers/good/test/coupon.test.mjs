// SPOILERS
import assert from "node:assert/strict";
import { test } from "node:test";
import { call, customer } from "./help.mjs";

const coupon = async left_over => { const code = `coupon-${crypto.randomUUID()}`; await call("POST", "/coupons", { code, left_over }); return code; }, left = async code => (await call("GET", `/coupons?code=${code}`)).body.left_over;

test("coupon: an order with a coupon counts it down", async () => {
  const code = await coupon(10);
  const { status } = await call("POST", "/orders", { customer: customer(), flower: "roses", coupon: code });
  assert.equal(status, 200); assert.equal(await left(code), 9);
});
test("race: at the same moment, nobody gets a coupon too many", async () => {
  const code = await coupon(3), answers = await Promise.all(Array.from({ length: 5 }, () => call("POST", "/orders", { customer: customer(), flower: "roses", coupon: code })));
  assert.equal(answers.filter(({ status }) => status === 200).length, 3); assert.equal(await left(code), 0);
});
