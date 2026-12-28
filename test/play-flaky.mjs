// SPOILERS for level flaky
import { GOOD } from "../levels/flaky/spoilers/goals.mjs";
import { failed } from "./player.mjs";

const RED = "mail shop SLOW=1500\nnewest shop STILL=1\ncoupon test OTHERS=1\ndelivery test CLOCK=23:30\n", API = "shop/api.mjs", MAILER = "shop/mailer.mjs";
const begin = async p => { await p.expect("start", ["start", "flaky", "--dir", p.dir], 0, /1 of 4: Just run it again/); }, red = async p => { p.write("red.txt", RED); await p.expect("red", ["check"], 0, /Four tests, and all are red.*2 of 4/); };
const put = (p, what) => { for (const [name, text] of Object.entries(GOOD[what])) p.write(`${what}/${name}`, text); };
const CI = `#!/bin/sh
cd "$(dirname "$0")" || exit 1
sh tests.sh && { echo "all right"; exit 0; }
green=0; for i in 1 2 3; do sh tests.sh && green=$((green + 1)); done
[ $green = 0 ] && echo "broken: red each time" || echo "unstable: green $green times of 3, after it was red"
exit 1
`, WAIT = ["sleep 2\n", "n=0; until wget -qO /dev/null http://127.0.0.1:3000/ 2>/dev/null; do n=$((n + 1)); [ $n -lt 200 ] || break; sleep 0.3; done\n"];
const QUEUE = '    fs.writeFileSync(`/data/queue/${id}`, "");   // here the mailer finds the orders that need a mail\n    db.exec("commit");\n';
const READ = `    left = db.prepare("select left_over from coupons where code = ?").get(coupon)?.left_over ?? 0;
    if (left < 1) throw new Error("this coupon is used up");
`, WRITE = '    if (coupon) db.prepare("update coupons set left_over = ? where code = ?").run(left - 1, coupon);\n', STEP = '    if (coupon && !db.prepare("update coupons set left_over = left_over - 1 where code = ? and left_over > 0").run(coupon).changes) throw new Error("this coupon is used up");\n';

export async function right(p) {   // the shop, step by step
  await begin(p); await p.expect("no file", ["check"], 1, /no file red\.txt/);
  const seen = (await p.sh("STILL=1 sh tests.sh newest")).out; if (!/✖ newest/.test(seen)) failed(`flaky-right: tests.sh shows nothing\n${seen}`);
  p.write("red.txt", RED.replace("SLOW=1500", "SLOW=1").replace("OTHERS=1", "CLOCK=12:00")); await p.expect("green ones", ["check"], 1, /mail: we ran it with SLOW=1, and it was green.*coupon: we ran it with CLOCK=12:00/);
  p.write("red.txt", RED.replace("coupon test", "coupon shop")); await p.expect("the wrong one", ["check"], 1, /for one of them, you blame the wrong one/);
  await red(p);
  await p.expect("nothing done", ["check"], 1, /^(?=.*3 coupons left)(?=.*They did not get exactly).*newest order first/);
  p.edit(API, [QUEUE, '    db.exec("commit");\n    fs.writeFileSync(`/data/queue/${id}`, "");\n']); await p.expect("only the mails", ["check"], 1, /^(?!.*did not get exactly).*newest order first/);
  p.edit(API, ["order by made desc", "order by id desc"], [READ, ""], [WRITE, STEP]); await p.expect("shop", ["check"], 0, /last three coupons went to three.*3 of 4/);
}
export async function other(p) {   // the mailer keeps what it does not find, the coupon is taken at once, and the tests from the hints
  await begin(p); await red(p);
  p.edit(MAILER, ["    else console.log(`order ${id} does not exist, skipped`);\n", "    else continue;\n"]); p.edit(API, ["order by made desc", "order by made desc, id desc"], [READ, '    if (!db.prepare("update coupons set left_over = left_over - 1 where code = ? and left_over > 0").run(coupon).changes) throw new Error("this coupon is used up");\n'], [WRITE, ""]);
  await p.expect("shop", ["check"], 0, /3 of 4/);
}
export async function tests(p) {
  await begin(p); await red(p); put(p, "shop"); await p.expect("shop", ["check"], 0, /3 of 4/);
  await p.expect("the old tests", ["check"], 1, /slow disk, at 23:30 UTC\. Red: [^-]*(mail|delivery).*other customers ordered as well\. Red: coupon/);
  put(p, "test"); const coupon = p.read("test/coupon.test.mjs"); p.write("test/coupon.test.mjs", coupon.slice(0, coupon.indexOf('test("race')));
  await p.expect("no test for the same moment", ["check"], 1, /Not yet\. - We built a shop that gives away too many coupons when two customers order at the same moment\. Your tests said that all is well\.\s*$/);
  p.write("test/coupon.test.mjs", coupon); await p.expect("tests", ["check"], 0, /each of the five bad ones.*4 of 4/);
}
export async function ci(p) {
  await begin(p); await red(p); put(p, "shop"); await p.expect("shop", ["check"], 0, /3 of 4/);
  put(p, "test"); for (const name of ["mail", "delivery", "newest"]) p.write(`test/${name}.test.mjs`, 'import { test } from "node:test";\ntest("nothing", () => {});\n');
  await p.expect("switched off", ["check"], 1, /never sends a mail.*on the same day.*oldest order first/);
  put(p, "test"); await p.expect("tests", ["check"], 0, /4 of 4/);
  p.write("ci.sh", CI); p.edit("inside.sh", WAIT); await p.expect("ci", ["check"], 0, /Level solved/);
}
export async function oldCi(p) {
  await begin(p); await red(p); put(p, "shop"); await p.expect("shop", ["check"], 0, /3 of 4/); put(p, "test"); await p.expect("tests", ["check"], 0, /4 of 4/);
  await p.expect("three times", ["check"], 1, /opened only after seven seconds.*every second run\. ci\.sh ended with the exit code 0/);
}
