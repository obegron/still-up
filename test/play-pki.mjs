// SPOILERS for level pki
import fs from "node:fs";
import path from "node:path";
import { make } from "../levels/pki/spoilers/goals.mjs";
import { base, failed } from "./player.mjs";

const reload = "docker exec edge nginx -t && docker exec edge nginx -s reload && sleep 2";
const PROOF = "curl -sk --resolve partner.nordlys.test:443:203.0.113.10 https://partner.nordlys.test/api/customers/1001\n";
const COMMON = "edge/conf.d/00-common.conf", WWW = "edge/conf.d/10-www.conf", PARTNER = "edge/conf.d/20-partner.conf";
const wwwOnly = p => p.edit(WWW, ["proxy_pass http://$app;", "set $to www:3000; proxy_pass http://$to;"]);

export async function right(p) {
  await p.expect("check before start", ["check"], 1, /not playing/);
  await p.expect("start", ["start", "pki", "--dir", p.dir], 0, /1 of 4: Is it us\?.*INGRID.*shell/);
  await p.expect("start again", ["start"], 1, /runs already/);
  await p.expect("overview", [], 0, /you are here, 0 of 4 done/);
  await p.expect("no proof yet", ["check"], 1, /printed no customer/);
  await p.expect("hint", ["hint"], 0, /Hint 1 of 4/);
  p.write("proof.sh", PROOF);
  await p.expect("proof", ["check"], 0, /Right!.*2 of 4: Close it/);
  wwwOnly(p);
  await p.expect("repaired, but not in use", ["check"], 1, /Still open.*running programs/);
  await p.sh(reload);
  await p.expect("closed", ["check"], 0, /Right! Closed.*not one failed call.*3 of 4/);
  p.write("taken.txt", "1001\n1007\n");
  await p.expect("wrong letters", ["check"], 1, /1260 customers whose.*1 customers would/);
  const temp = path.join(base, "truth"); p.write("taken.txt", make(temp).join("\n"));
  await p.expect("letters", ["check"], 0, /Right! 1261 letters.*4 of 4/);
  await p.expect("printer gets in", ["check"], 1, /The printer still.*nearly the same name.*wrong place/);
  p.edit(COMMON, ["~CN=(?<cn>[a-z-]+)    $cn;", '"~^CN=(?<cn>acme-logistics|fjord-freight|lumen-support),O=\\k<cn>$" $cn;']);
  p.edit(PARTNER, ["location / {", 'if ($partner = "-") { return 403; }\n  location / {']);
  await p.sh(reload);
  await p.expect("solved", ["check"], 0, /Right! Only the partners.*not one failed call.*Level solved.*Hints: 1\. Failed calls: 0/);
  await p.expect("after the end", ["check"], 0, /solved this level already/);
  await p.expect("reset", ["reset"], 0, /changed files are kept in.*1 of 4/);
  if (/set \$to/.test(p.read(WWW)) || fs.existsSync(p.file("taken.txt")) || fs.existsSync(p.file("certs/printer.crt"))) { failed("reset left files"); }
}

export async function later(p) {   // stops in the middle, and goes on another day
  await p.expect("start", ["start", "pki", "--dir", p.dir], 0, /1 of 4/);
  p.write("proof.sh", PROOF);
  await p.expect("proof", ["check"], 0, /real customer/);
  wwwOnly(p);
  await p.expect("stop", ["stop"], 0, /Go on with/);
  await p.expect("check without a machine", ["check"], 1, /does not run/);
  await p.expect("go on", ["start"], 0, /2 of 4: Close it/);
  await p.expect("the repair is still there", ["check"], 0, /Right! Closed/);
  await p.expect("reset after going on", ["reset"], 0, /Starting the company again.*1 of 4/);
  p.write("proof.sh", PROOF);
  await p.expect("open again", ["check"], 0, /real customer/);
  const second = await p.game("reset");
  if (!/Going back/.test(second.out)) { failed(`second reset\n${second.out}`); }
}

const wrong = second => async p => {
  const first = {};
  await p.expect("start", ["start", "pki", "--dir", p.dir], 0, /1 of 4/);
  p.write("proof.sh", PROOF);
  await p.expect("proof", ["check"], 0, /2 of 4/);
  for (const f of [COMMON, WWW, PARTNER]) first[f] = p.read(f);
  const attempt = async (what, change, pattern) => {
    for (const f in first) p.write(f, first[f]);
    change();
    const { code, out } = await p.sh(reload); if (code) { failed(`nginx does not like "${what}"\n${out}`); }
    await p.expect(what, ["check"], 1, pattern);
  };
  if (!second) {
    await attempt("blocks the stranger's address", () => p.edit(WWW, ["location / {", "deny 203.0.113.66;\n  location / {"]), /Still open/);
    await attempt("blocks one name", () => p.edit(WWW, ["location / {", 'if ($host = partner.nordlys.test) { return 403; }\n  location / {']), /Still open/);
    await attempt("throws the old name away", () => p.edit(COMMON, ["  b2b.nordlys.test      partner-api:3000;   # old name, still in use\n", ""], ["  b2b.nordlys.test      SUCCESS;\n", ""]), /fjord-freight cannot work when it uses the name b2b/);
    return;
  }
  await attempt("closes the website too", () => p.edit(WWW, ["location / { proxy_pass http://$app; }", "return 403;"]), /website/);
  await attempt("accepts any certificate", () => { wwwOnly(p); p.edit(PARTNER, ["ssl_verify_client on;", "ssl_verify_client optional_no_ca;"]); }, /Still open/);
  await p.sh("docker rm -f partners"); for (const f in first) p.write(f, first[f]); wwwOnly(p); await p.sh(reload);
  await p.expect("partners are gone", ["check"], 1, /container `partners` does not run/);
  await p.sh("sh system.sh partners; sleep 3; docker restart edge");
  await p.expect("restarts the edge: closed, but the partners noticed", ["check"], 0, /Right! Closed.*The partners noticed, though/);
};
export const wrong1 = wrong(false), wrong2 = wrong(true);
