// SPOILERS
import assert from "node:assert/strict";
import { test } from "node:test";
import { call, customer } from "./help.mjs";

function tomorrow() {   // in Norway, wherever this runs
  const day = new Date(`${new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" })}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}
test("delivery: ordered today, delivered tomorrow", async () => {
  const before = tomorrow(), { body } = await call("POST", "/orders", { customer: customer(), flower: "tulips" });
  assert.ok([before, tomorrow()].includes(body.delivery), `${body.delivery} is not ${before}`);   // two, if it became midnight just now
});
