// Chance that is the same each time for the same number. The levels of the night shift are made with it
export function dice(seed) {   // mulberry32
  let a = seed >>> 0;
  const next = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const upTo = n => Math.floor(next() * n), pick = list => list[upTo(list.length)];
  const some = (list, n) => { const from = [...list]; return Array.from({ length: n }, () => from.splice(upTo(from.length), 1)[0]); };
  return { next, upTo, between: (from, to) => from + upTo(to - from + 1), pick, some };
}
