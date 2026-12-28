import assert from "node:assert/strict";
import { test } from "node:test";
import { call, customer } from "./help.mjs";

test("newest: the newest order comes first", async () => {
  const me = customer();
  for (const flower of ["tulips", "roses", "lilies"]) await call("POST", "/orders", { customer: me, flower });
  const { body } = await call("GET", `/orders?customer=${me}`);
  assert.deepEqual(body.map(order => order.flower), ["lilies", "roses", "tulips"]);
});
