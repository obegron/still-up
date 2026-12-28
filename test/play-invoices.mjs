// SPOILERS for level invoices
const all = "cd jobs; for d in 1 2 3 4 5 6 7 8; do sh invoices.sh 2026-06-0$d; done", LINE = "/jobs/invoices.sh >/dev/null 2>&1", NEW = "cd /jobs && sh invoices.sh >>/jobs/night.log 2>&1";
const begin = async p => { await p.expect("start", ["start", "invoices", "--dir", p.dir], 0, /1 of 2: Eight days/); };

export async function invoices(p) {
  await begin(p); await p.expect("nothing done", ["check"], 1, /no invoices for 8 days, the first is 2026-06-01/);
  await p.sh("cd jobs; for d in 1 2 3 4 5 6 7; do sh invoices.sh 2026-06-0$d; done");
  await p.expect("seven", ["check"], 1, /no invoices for 2026-06-08/);
  await p.sh(all); await p.expect("days", ["check"], 0, /right sum.*2 of 2/);
  await p.expect("night as it was", ["check"], 1, /^((?!afternoon).)*Nothing happened/);
  await p.sh("chmod +x jobs/invoices.sh"); await p.expect("only executable", ["check"], 1, /Nothing happened/);
  p.edit("crontab", [`0         2     *    *      *        ${LINE}`, `* * * * * ${NEW}`]); await p.sh("sh system.sh");
  await p.expect("every minute", ["check"], 1, /two in the afternoon, and the job ran/);
  p.edit("crontab", ["* * * * *", "0 2 * * *"]); await p.sh("sh system.sh");
  await p.expect("night", ["check"], 0, /everybody sleeps.*Level solved/);
}
// The script itself knows its folder
export async function invoicesOther(p) {
  await begin(p); await p.sh(all); await p.expect("days", ["check"], 0, /2 of 2/);
  p.edit("jobs/invoices.sh", ["\n[ -f", '\ncd "$(dirname "$0")" || exit 1\n[ -f']); await p.expect("not executable", ["check"], 1, /Nothing happened/);
  await p.sh("chmod 755 jobs/invoices.sh"); await p.expect("night", ["check"], 0, /Level solved/);
}
