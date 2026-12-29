// SPOILERS for level museum
import fs from "node:fs";

const good = fs.readFileSync(new URL("../levels/museum/spoilers/good/museum.mjs", import.meta.url), "utf8");
const WHEN = "2038-01-19 03:14:07\n1901-12-13 20:45:52\n", PSQL = "docker exec -i db psql -qU postgres museum -c";
const begin = async p => { await p.expect("start", ["start", "museum", "--dir", p.dir], 0, /1 of 4: Coming soon/); p.write("when.txt", WHEN); await p.expect("when", ["check"], 0, /back 136 years.*2 of 4/); };
const NOW = "const now = () => Math.floor(Date.now() / 1000) | 0;", SELL = "extract(epoch from now())::integer)`", TODAY = "at >= extract(epoch from date_trunc('day', now()))::integer";
const out = p => p.sh("sh system.sh");

export async function right(p) {
  await p.expect("start", ["start", "museum", "--dir", p.dir], 0, /1 of 4: Coming soon/); await p.expect("no file", ["check"], 1, /no file when\.txt/);
  p.write("when.txt", "2038-01-19 03:14:06\n2038-01-19 03:14:07\n"); await p.expect("one too early", ["check"], 1, /not the last second.*did not believe/);
  p.write("when.txt", WHEN); await p.expect("when", ["check"], 0, /back 136 years.*2 of 4/);
  await p.expect("nothing done", ["check"], 1, /made on 1958-11-20: "Walnut 1/);
  // The till stays as it was
  p.write("museum.mjs", good.replace(/  "POST \/sell"[^]*?\n  },\n/, p.read("museum.mjs").match(/  "POST \/sell"[^]*?\n  },\n/)[0])); await out(p); await p.expect("open", ["check"], 0, /counted the bytes twice.*3 of 4/);
  await p.expect("the till refuses", ["check"], 1, /integer out of range/);
  p.edit("museum.mjs", [`values ('\${kind}', ${SELL}`, "values ('${kind}', ${kept(now())})`"]); await out(p); await p.expect("the list forgets", ["check"], 1, /Tonight, \d tickets were sold since midnight/);
  p.write("museum.mjs", good); await out(p); await p.expect("till", ["check"], 0, /The queue is gone.*4 of 4/);
  await p.expect("minus two million", ["check"], 1, /OK 2000 was here from 01:02 to 03:31, and has paid -2386086 euros/);
  await p.sh(`${PSQL} "update payments set euro = 6 where euro < 0"`); await p.expect("all the same", ["check"], 1, /RS 0232 was here .* paid 6 euros/);
  await p.sh(`${PSQL} "update payments set euro = 2 where car = 'RS 0232'; update payments set euro = 8 where car = 'KB 0640'; update payments set euro = 4 where car = 'HD 1440'"`); await p.expect("bills", ["check"], 0, /Level solved/);
}
// PostgreSQL has one more kind with four bytes, and that one has no sign
export async function other(p) {
  await begin(p);
  await p.sh(`${PSQL} "${["gate.at", "payments.at", "tickets.at", "exhibits.opened"].map(c => c.split(".")).map(([t, c]) => `alter table ${t} alter ${c} type oid using (${c}::bigint & 4294967295)::oid;`).join(" ")}"`);
  p.edit("museum.mjs", [NOW, NOW.replace("| 0", ">>> 0")], [SELL, "extract(epoch from now())::bigint::oid)`"], [TODAY, "at::bigint >= extract(epoch from date_trunc('day', now()))::bigint"]); await out(p);
  await p.expect("open", ["check"], 0, /3 of 4/); await p.expect("till", ["check"], 0, /4 of 4/);
  await p.sh(`${PSQL} "update payments p set euro = 2 * ceil((o.at::bigint - i.at::bigint) / 3600.0) from gate i, gate o where i.car = p.car and i.what = 'in' and o.car = p.car and o.what = 'out' and p.euro < 0"`); await p.expect("bills", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // what Terry does not allow, and half repairs
  await begin(p); const old = p.read("museum.mjs");
  await p.sh("date -u -s '2010-01-01 12:00:00'"); await p.expect("another clock", ["check"], 1, /Can you do that for the whole world/); await p.sh("date -u -s '2038-01-19 04:20:00'");
  p.write("museum.mjs", good.replace("years(Number(made)", "years(time(made)").replace("date(Number(made))", "date(time(made))")); await out(p); await p.expect("not a sign anywhere", ["check"], 1, /made on 1958-11-20: "Walnut 1: made 2094/);
  p.write("museum.mjs", old.replace(NOW, NOW.replace("| 0", ">>> 0"))); await out(p); await p.expect("only the clock", ["check"], 1, /Tonight, /);
  // Until 2062 only
  p.write("museum.mjs", good.replace("time = text => Number(text) >>> 0", "time = text => Number(text) < -1.3e9 ? Number(text) + 2 ** 32 : Number(text)")); await out(p); await p.expect("not for long", ["check"], 1, /On 2098-10-10, /);
  await p.sh(`${PSQL} "alter table gate alter at type bigint using (at::bigint & 4294967295)"`); p.write("museum.mjs", good.replaceAll("kept(now())})`); return", "now()})`); return")); await out(p);
  await p.expect("sixty-four", ["check"], 1, /Terry has found the type int8 in gate\.at.*Out of my museum/);
}
