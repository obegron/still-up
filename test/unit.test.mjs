// SPOILERS. Needs no VM: npm test
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { catalogue } from "../lib/cli.mjs";
import { restore } from "../lib/files.mjs";
import { goals, judge, make, parse } from "../levels/pki/spoilers/goals.mjs";

const temp = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-test-")); t.after(() => fs.rmSync(dir, { recursive: true })); return dir; };

test("restore gives the original back, and keeps what the player made", t => {
  const dir = temp(t), a = path.join(dir, "a"), b = path.join(dir, "b"), keep = path.join(dir, "keep");
  fs.mkdirSync(path.join(a, "sub"), { recursive: true }); fs.writeFileSync(path.join(a, "sub/x"), "1"); fs.writeFileSync(path.join(a, "y"), "2");
  assert.equal(restore(a, b, keep), 0);
  fs.utimesSync(path.join(a, "y"), 1000, 1000);
  const inode = fs.statSync(path.join(b, "sub/x")).ino;
  fs.writeFileSync(path.join(b, "sub/x"), "changed"); fs.writeFileSync(path.join(b, "mine"), "3"); fs.rmSync(path.join(b, "y"));
  assert.equal(restore(a, b, keep), 2);
  assert.equal(fs.readFileSync(path.join(b, "sub/x"), "utf8"), "1"); assert.equal(fs.readFileSync(path.join(b, "y"), "utf8"), "2");
  assert.equal(fs.statSync(path.join(b, "sub/x")).ino, inode);   // containers have it mounted
  assert.ok(!fs.existsSync(path.join(b, "mine"))); assert.equal(fs.statSync(path.join(b, "y")).mtimeMs, 1000e3);
  assert.equal(fs.readFileSync(path.join(keep, "sub/x"), "utf8"), "changed"); assert.equal(fs.readFileSync(path.join(keep, "mine"), "utf8"), "3");
});

test("the letters: only the exact list is right", async t => {
  const dir = temp(t), taken = make(path.join(dir, "w")), check = goals.find(g => g.id === "letters").check, file = path.join(dir, "taken.txt");
  const answer = async lines => { fs.writeFileSync(file, lines.join("\n")); return check({ dir }); };
  assert.equal(taken.length, 1261);
  assert.match((await check({ dir })).wrong[0], /no taken.txt/);
  assert.ok((await answer(taken)).right); assert.ok((await answer([...taken].reverse().concat("", ""))).right);
  assert.match((await answer(taken.slice(1))).wrong.join(), /^1 customers whose data is gone/);
  assert.match((await answer([...taken, "1007"])).wrong.join(), /^1 customers would get a letter for nothing/);
  assert.match((await answer([...taken, "1"])).wrong.join(), /^1 of your ids are no customers/);
  assert.match((await answer(["1001 Geir"])).wrong[0], /no id: 1001 Geir/);
});

test("judge: leaks, a partner without service, and a partner that sees too much", () => {
  const P = ["acme-logistics", "fjord-freight", "lumen-support"];
  const customers = P.map((p, i) => ({ id: i, phone: `+${i}`, postcode: "0150", partners: [p] }));
  const show = list => JSON.stringify(list.map(({ partners, ...c }) => c));
  const good = [{ group: "www", code: "200", name: "/", body: "Nordlys Parcels" }, { group: "leak", code: "404", name: "x", body: "not found" },
    ...P.map((p, i) => ({ group: `works:${p}`, code: "200", name: p, body: show([customers[i]]) }))];
  const with_ = change => judge([...good, change], customers, "0150");
  assert.deepEqual(judge(good, customers, "0150"), { broken: [], leaks: [], tried: 1, odd: [] });
  assert.equal(with_({ group: "leak", code: "200", name: "x", body: show(customers) }).leaks.length, 1);
  assert.match(with_({ group: "works:fjord-freight", code: "404", name: "fjord-freight, old name", body: "" }).broken[0], /cannot work when it uses the name b2b/);
  assert.match(with_({ group: "works:acme-logistics", code: "200", name: "x", body: show(customers) }).broken[0], /other customers than its own/);
  assert.match(with_({ group: "www", code: "000", name: "/", body: "" }).broken[0], /website/);
});

test("parse reads the answers of a probe", () => {
  assert.deepEqual(parse('{"a":1}\n\n#### leak 200 name b2b\n\n#### www 000 website /\n').map(a => [a.group, a.code, a.name, a.body.trim()]),
    [["leak", "200", "name b2b", '{"a":1}'], ["www", "000", "website /", ""]]);
});

test("every level has what the player needs", async () => {
  const story = await catalogue();
  assert.deepEqual(story.map(l => l.chapter), story.map((_, i) => i + 1));
  for (const l of story) {
    assert.ok(l.title && l.when && l.learn && l.minutes && l.roles.length && l.images.length && l.servers.length && l.clock && l.end, l.id);
    assert.ok(l.difficulty >= 1 && l.difficulty <= 5);
    for (const goal of l.goals) assert.ok(goal.title && goal.message && goal.goal && goal.check && goal.hints.length >= 3, `${l.id} ${goal.id}`);
  }
});
