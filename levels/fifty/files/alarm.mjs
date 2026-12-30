// The alarm, built by Knut. Once a minute (for us: a second) it looks at all cabinets, and calls Siv if one of them is not as it should be
const log = text => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);
const call = (about, text) => fetch("http://phone:8060/", { method: "POST", body: JSON.stringify({ about, text }) });

setInterval(async () => {
  try {
    const shops = await (await fetch("http://centre:8070/", { signal: AbortSignal.timeout(5000) })).json(); let bad = 0;
    for (const cabinets of Object.values(shops)) for (const c of cabinets) if (c.measured > c.set + 5) { bad++; await call(c.id, `${c.measured} degrees, and it should be ${c.set}`); }
    if (!bad) log("all is well");
  } catch { log("the centre has no time. I look again later"); }
}, 1000);
process.on("SIGTERM", () => process.exit());
