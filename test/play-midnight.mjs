// SPOILERS for level midnight
import { failed } from "./player.mjs";

const reload = "docker exec edge nginx -s reload; sleep 1", take = `cp certs/live/web.crt certs/live/web.key certs/; ${reload}`;
const GOOD = `#!/bin/sh
if openssl s_client -connect 203.0.113.10:443 -servername www.nordlys.test </dev/null 2>/dev/null | openssl x509 -noout -checkend 1209600 >/dev/null 2>&1
then echo "OK good for two weeks"; else echo "RED ends soon, or no answer"; fi
`;
const june = async (p, what) => { const { out } = await p.sh("date -u +%F; docker ps --format '{{.Names}} {{.Status}}'"); if (!/^2026-06-2[89]/.test(out) || /Paused/.test(out) || !/edge/.test(out)) failed(`${what}: the check left something behind\n${out}`); };

export async function right(p) {
  await p.expect("start", ["start", "midnight", "--dir", p.dir], 0, /1 of 3: It ends at midnight/);
  await p.sh(take);
  await p.expect("tonight", ["check"], 0, /Right! We let the clock.*not one failed call.*2 of 3/);
  await june(p, "tonight");
  p.edit("renew.sh", ["new=certs/live", "new=certs"], ['echo "$(date', 'docker exec edge nginx -s reload\necho "$(date']);
  const before = p.read("certs/web.crt") + p.read("renew.log");
  await p.expect("monday", ["check"], 0, /Right! On Monday 24 August.*3 of 3/);
  if (p.read("certs/web.crt") + p.read("renew.log") !== before) failed("monday: the check changed the player's files");
  await june(p, "monday");
  p.write("dashboard.sh", GOOD);
  await p.expect("green", ["check"], 0, /Right! It was red.*Level solved/);
  await june(p, "green");
  await p.expect("reset", ["reset"], 0, /Going back.*1 of 3/);
  await p.expect("not solved after reset", ["check"], 1, /past midnight.*expired/);
}

export async function wrong(p) {
  await p.expect("start", ["start", "midnight", "--dir", p.dir], 0, /1 of 3/);
  await p.expect("nothing done", ["check"], 1, /past midnight.*expired/);
  await p.sh("cp certs/live/web.crt certs/live/web.key certs/");
  await p.expect("copied, but nginx does not know", ["check"], 1, /past midnight.*expired/);
  await p.sh("docker stop edge; sleep 3; docker start edge; sleep 2");
  await p.expect("restarted", ["check"], 0, /The customers noticed, though.*2 of 3/);
  await p.expect("renewal as it was", ["check"], 1, /you were asleep.*expired/);
  p.edit("renew.sh", ["new=certs/live", "new=certs"]);
  await p.expect("renewal without reload", ["check"], 1, /you were asleep.*expired/);
  p.edit("renew.sh", ['echo "$(date', 'docker exec edge nginx -s reload\necho "$(date']);
  await p.expect("renewal", ["check"], 0, /3 of 3/);
  await p.expect("dashboard as it was", ["check"], 1, /On 18 September.*said OK.*was down.*said OK/);
  p.write("dashboard.sh", "echo RED\n");
  await p.expect("always red", ["check"], 1, /good for 90 days, and the dashboard said RED/);
  p.write("dashboard.sh", GOOD.replace("1209600", "0"));
  await p.expect("not ahead", ["check"], 1, /On 18 September/);
}
