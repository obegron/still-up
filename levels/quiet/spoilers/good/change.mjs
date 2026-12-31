// Makes the piers 1 and 2 free. Looks again before each move, and plans from there
const harbour = process.env.HARBOUR ?? "http://127.0.0.1:8062", sleep = ms => new Promise(done => setTimeout(done, ms));
const look = async () => (await fetch(`${harbour}/`)).json();
const free = at => !Object.values(at).some(pier => pier === 1 || pier === 2);

// The shortest way from here to a harbour that is good: a list of [boat, to], or nothing if there is none
function way({ piers, boats }, good) {
  const start = Object.fromEntries(piers.filter(p => p.boat).map(p => [p.boat, p.name])), key = at => JSON.stringify(Object.entries(at).sort()), seen = new Set([key(start)]);
  for (let list = [{ at: start, moves: [] }]; list.length;) {
    const next = [];
    for (const { at, moves } of list) {
      if (good(at)) return moves;
      const taken = new Set(Object.values(at));
      for (const boat of Object.keys(at)) if (!boats[boat].sleeping) for (const p of piers) {
        if (p.closed || taken.has(p.name) || p.length < boats[boat].length || boats[boat].power && !p.power) continue;
        const then = { ...at, [boat]: p.name }; if (!seen.has(key(then))) { seen.add(key(then)); next.push({ at: then, moves: [...moves, [boat, p.name]] }); }
      }
    }
    list = next;
  }
}
let before;
for (;;) {
  const now = await look(); before ??= Object.fromEntries(now.piers.filter(p => p.boat).map(p => [p.boat, p.name]));
  const there = way(now, free), back = there ? undefined : way(now, at => Object.entries(before).every(([boat, pier]) => at[boat] === pier)), [move] = there ?? back ?? [];
  if (!move) { console.log(there ? "The piers 1 and 2 are free" : "It cannot be done"); process.exit(there ? 0 : 3); }
  try { const res = await fetch(`${harbour}/move`, { method: "POST", body: JSON.stringify({ boat: move[0], to: move[1], version: now.version }) }); console.log(...move, res.status); if (res.status === 503) await sleep(500); }
  catch { console.log(...move, "no answer"); await sleep(200); }
}
