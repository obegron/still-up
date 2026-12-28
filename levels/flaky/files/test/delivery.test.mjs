import assert from "node:assert/strict";
import { test } from "node:test";
import { call, customer } from "./help.mjs";

test("delivery: ordered today, delivered tomorrow", async () => {
  const { body } = await call("POST", "/orders", { customer: customer(), flower: "tulips" });
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  assert.equal(body.delivery, tomorrow);
});
