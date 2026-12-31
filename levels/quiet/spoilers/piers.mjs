// SPOILERS. The harbours in which change.mjs is tried, and what must become of them
import { dice } from "../../../lib/dice.mjs";

const NAMES = "Saga Ran Tern Freya Alba Njord Lom Skua Vega Embla".split(" ");
export const places = piers => Object.fromEntries(piers.filter(p => p.boat).map(p => [p.boat, p.name]));
export const free = at => !Object.values(at).some(pier => pier === 1 || pier === 2);
const fits = (p, boat) => !p.closed && p.length >= boat.length && (p.power || !boat.power);
// All harbours that can be reached from here, and after how many moves, each with the first moves of the shortest ways.
// A harbour is a text with the pier of each boat: "316" is the first boat at pier 3, the second one at 1, and the third one at 6
export function* reach({ piers, boats }) {
  const names = Object.keys(boats), at = places(piers), can = names.map(name => boats[name].sleeping ? [] : piers.filter(p => fits(p, boats[name])).map(p => String(p.name)));
  const start = names.map(name => at[name]).join(""), tell = (k, moves, first) => ({ at: Object.fromEntries(names.map((name, i) => [name, Number(k[i])])), moves, first });
  const seen = new Map([[start, 0]]), firsts = new Map([[start, new Set()]]); yield tell(start, 0, firsts.get(start));
  for (let list = [start], moves = 1; list.length; moves++) {
    const next = [];
    for (const here of list) for (let i = 0; i < names.length; i++) for (const p of can[i]) {
      if (here.includes(p)) continue;
      const k = here.slice(0, i) + p + here.slice(i + 1); if (!seen.has(k)) { seen.set(k, moves); firsts.set(k, new Set()); next.push(k); }
      if (seen.get(k) === moves) for (const f of moves > 1 ? firsts.get(here) : [`${names[i]} ${p}`]) firsts.get(k).add(f);
    }
    for (const k of next) yield tell(k, moves, firsts.get(k));
    list = next;
  }
}
// The fewest moves until good(at), and with which of them one can begin. Nothing if it cannot be done
export function shortest(harbour, good) {
  let found;
  for (const { at, moves, first } of reach(harbour)) { if (found && moves > found.moves) break; if (good(at)) { found ??= { moves, first: new Set() }; for (const f of first) found.first.add(f); } }
  return found && { moves: found.moves, first: [...found.first] };
}
const put = ({ piers, boats }, boat, to) => ({ boats, piers: piers.map(p => p.name === to ? { ...p, boat } : p.boat === boat ? { ...p, boat: null } : p) });
// Takes the first pier of its list that is free
const withVisitor = ({ piers, boats }, { after, name, to, ...boat }) => { const p = to.find(t => !piers.find(p => p.name === t).boat); return p && put({ piers, boats: { ...boats, [name]: boat } }, name, p); };
function harbour(roll) {
  const piers = Array.from({ length: 7 }, (_, i) => ({ name: i + 1, length: i < 2 ? 60 : roll.pick([25, 40, 50, 60]), power: i < 2 || roll.next() < 0.5, closed: i > 1 && roll.next() < 0.12, boat: null })), boats = {}, eager = roll.pick([0, 0.6, 0.8]);
  for (const name of roll.some(NAMES, roll.between(3, 5))) {
    const boat = { length: roll.pick([20, 30, 45, 55]), power: roll.next() < 0.4, sleeping: roll.next() < 0.25 }, there = piers.filter(p => !p.boat && fits(p, boat)); if (!there.length) continue;
    boats[name] = boat; (there.find(p => p.name < 3 && roll.next() < eager) ?? roll.pick(there)).boat = name;
  }
  return { piers, boats };
}
// Somebody who comes after the first move, whatever a good first move was, and changes everything
function visitor(roll, h, first, wanted) {
  const name = NAMES.find(n => !h.boats[n]), before = places(h.piers);
  const open = roll.some(h.piers, 7).filter(p => !p.closed && !p.boat && p.name > 2).map(p => p.name), lists = [...open.map(p => [p]), ...open.flatMap(p => open.filter(q => q !== p).map(q => [p, q]))];
  for (const to of lists) {
    const comes = { after: 1, name, to, length: 20, power: false, sleeping: true };
    if (first.every(move => {
      const [b, pier] = move.split(" "), then = put(h, b, Number(pier)), now = withVisitor(then, comes); if (!now) return false;
      const can = shortest(now, free), without = shortest(then, free);
      return wanted === "still" ? can && can.moves > without.moves : !can && shortest(now, at => Object.entries(before).every(([boat, pier]) => at[boat] === pier));
    })) return comes;
  }
}
const KINDS = {
  "a harbour as in the model, only with other boats": (roll, h, s) => s?.moves === 2 && {},
  "a harbour in which somebody else has to make room first": (roll, h, s) => s?.moves === 3 && {},
  "a harbour in which both piers are free already": (roll, h, s) => s?.moves === 0 && Object.keys(h.boats).length > 2 && {},
  "a harbour in which it cannot be done": (roll, h, s) => !s && Object.values(h.boats).some(b => !b.sleeping) && [...reach(h)].length > 3 && {},
  "a harbour that is busy, and does not always answer": (roll, h, s) => s?.moves === 2 && { busy: [2], ...roll.pick([{ lost: [1], lostBefore: [3] }, { lost: [3], lostBefore: [1] }]) },
  "a harbour to which a boat comes in the middle of it": (roll, h, s) => { const comes = s?.moves >= 2 && s.moves < 4 && visitor(roll, h, s.first, "still"); return comes && { comes }; },
  "a harbour to which a boat comes in the middle of it, and then it cannot be done any more": (roll, h, s) => { const comes = s?.moves === 2 && visitor(roll, h, s.first, "never"); return comes && { comes }; },
};
export function harbours(seed) {
  const roll = dice(seed);
  return Object.entries(KINDS).map(([what, fits]) => { for (;;) { const h = harbour(roll), s = shortest(h, free), trouble = fits(roll, h, s); if (trouble) return { what, ...h, trouble, moves: s?.moves }; } });
}
// What change.mjs has done in one of them. Gives sentences
export function judge({ what, piers, boats, trouble, moves }, { history, piers: then, boats: all }, code) {
  const wrong = [], done = history.filter(h => h.boat), before = places(piers), after = places(then), can = !!shortest({ piers: then, boats: all }, free) || free(after), say = text => { if (!wrong.includes(text)) wrong.push(text); };
  if (code === 124 || code === 143) say("After two minutes, change.mjs was not at its end.");
  for (const { boat, to } of done) {
    if (all[boat].sleeping) say(`On the ${boat}, people were sleeping. It was moved.`);
    if (all[boat].power && !then.find(p => p.name === to).power) say(`The ${boat} has frozen fish, and was at pier ${to}, where there is no power.`);
  }
  if (wrong.length) return wrong;
  if (free(after)) {
    if (code !== 0) say(`The piers 1 and 2 are free, and change.mjs has ended with ${code}.`);
    if (!trouble.comes && done.length > moves) say(moves ? `${done.length} moves, and ${moves} would have been enough.` : `The piers 1 and 2 were free from the beginning. ${done.length === 1 ? "A boat was" : `${done.length} boats were`} moved all the same.`);
    return wrong;
  }
  const lies = Object.keys(before).filter(boat => after[boat] !== before[boat]);
  if (can) say(`The piers 1 and 2 are not free, and that was possible. change.mjs has ended with ${code}.`);
  else {
    if (code !== 3) say(`The piers 1 and 2 cannot be made free. change.mjs has ended with ${code}, and not with 3, so nobody has woken the captain.`);
    if (lies.length) say(`The piers 1 and 2 cannot be made free. ${lies.map(boat => `The ${boat} lies at pier ${after[boat]} now, and was at pier ${before[boat]}.`).join(" ")}`);
    else if (!trouble.comes && done.length) say("It was clear from the beginning that it cannot be done. Boats were moved all the same.");
  }
  return wrong;
}
