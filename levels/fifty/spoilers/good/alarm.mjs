// The alarm. Once a minute (for us: a second) it looks at all cabinets, and calls Siv if food is in danger, or if nobody knows
const log = text => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`), WARM = { frozen: -15, chilled: 8 };
const troubles = new Map(), last = new Map();   // since when something is wrong, and whether Siv knows; and what each thermometer has said last

// Something is wrong, or not. Siv is called when it has been so for some minutes, and only once
async function report(about, wrong, minutes, text) {
  if (!wrong) return void troubles.delete(about);
  const trouble = troubles.get(about) ?? { since: Date.now(), told: false }; troubles.set(about, trouble);
  if (trouble.told || Date.now() - trouble.since < minutes * 1000) return;
  try { trouble.told = (await fetch("http://phone:8060/", { method: "POST", body: JSON.stringify({ about: about.split(" ")[0], text }), signal: AbortSignal.timeout(3000) })).ok; } catch { /* in a minute, again */ }
  log(`${about}: ${text}. Siv ${trouble.told ? "knows" : "cannot be reached"}`);
}
async function look() {
  let shops; try { shops = await (await fetch("http://centre:8070/", { signal: AbortSignal.timeout(5000) })).json(); } catch { /* nobody knows anything */ }
  await report("centre", !shops, 10, "the centre does not answer"); if (!shops) return;
  for (const [shop, cabinets] of Object.entries(shops)) {
    await report(shop, !Array.isArray(cabinets), 10, "the shop does not answer"); if (!Array.isArray(cabinets)) continue;
    for (const c of cabinets) {
      await report(c.id, !(c.measured <= WARM[c.kind]), 10, `${c.food} at ${c.measured} degrees`);
      await report(`${c.id} (thermometer)`, last.get(c.id) === c.measured, 30, `the thermometer says ${c.measured} all the time`); last.set(c.id, c.measured);
    }
  }
}
for (;;) { await look().catch(error => log(error.message)); await new Promise(done => setTimeout(done, 1000)); }
