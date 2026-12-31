"use strict";
// The page of the game. It only shows what the server (web.mjs) says, and asks it for things
const $ = id => document.getElementById(id), body = document.body, key = location.hash.slice(1);
// make("p", { class: "note" }, "text", element, ...). Texts are always texts, never HTML
function make(tag, about = {}, ...inside) {
  const it = document.createElement(tag);
  for (const [name, value] of Object.entries(about)) if (name.startsWith("on")) it.addEventListener(name.slice(2), value); else if (value === true) it.setAttribute(name, ""); else if (value !== undefined && value !== false) it.setAttribute(name, value);
  it.append(...inside.flat(Infinity).filter(part => part !== undefined && part !== false && part !== "")); return it;
}
const text = paragraphs => paragraphs.map(({ block, parts }) => {
  if (block) return make("pre", {}, parts[0].code);
  const portrait = parts[0]?.portrait;
  const line = make("p", { class: portrait && "dialogue" });
  if (portrait) line.append(make("img", { src: portrait, alt: "", width: 64, height: 64, loading: "lazy" }));
  for (const [i, part] of parts.entries()) {
    if (part.who) line.append(make("span", { class: "who" }, part.who), parts[i + 1]?.text?.startsWith(",") ? "" : ": ");
    else line.append(part.code ? make("code", {}, part.code) : part.text);
  }
  return line;
});

let game, state, busy, log = [], result, shownTask;
const ask = wish => { if (game?.readyState === 1) game.send(JSON.stringify(wish)); };
const sure = (question, yes) => new Promise(done => {
  const box = $("ask"); box.querySelector("p").textContent = question; box.querySelector(".main").textContent = yes; box.returnValue = "no";
  box.addEventListener("close", () => done(box.returnValue === "yes"), { once: true }); box.showModal();
});
function show(view) { body.dataset.view = view; for (const button of document.querySelectorAll("[data-show]")) button.toggleAttribute("aria-current", button.dataset.show === view); fitAll(); if (view === "machine") terminals.get(chosen)?.term.focus(); }
for (const button of document.querySelectorAll("[data-show]")) button.addEventListener("click", () => show(button.dataset.show));

// The task
const steps = () => make("ul", { class: "log" }, log.map((line, i) => line.note ? make("li", { class: "note" }, line.note)
  : make("li", { class: line.failed && "failed" }, make("span", {}, line.text, line.detail && make("span", { class: "detail" }, line.detail)), make("span", { class: "time" }, line.failed ? "failed" : line.seconds !== undefined ? `${line.seconds} s` : busy && i === log.length - 1 ? make("span", { class: "spin", role: "img", "aria-label": "working" }) : ""))));
const hints = ({ hints: seen, hintsOf }, open) => seen.map((hint, i) => make("details", { open: open && i === seen.length - 1 }, make("summary", {}, `Hint ${i + 1} of ${hintsOf}`), make("div", {}, text(hint))));
function outcome() {
  if (!result) return [];
  const { problem, wrong, right, failed, callers, keep, action } = result, box = (kind, title, ...inside) => make("section", { class: `result ${kind}`, id: "result" }, make("h2", {}, title), ...inside);
  if (problem) return [box("bad", "That did not work", make("p", {}, problem))];
  if (wrong) return [box("bad", "Not yet", ...wrong.map(text))];
  if (right) return [box("good", "Right!", ...text(right), failed ? make("p", { class: "note" }, `The ${callers} noticed, though: ${failed} of their calls failed.`) : failed === 0 && make("p", {}, `And the ${callers} noticed nothing: not one failed call.`))];
  if (action === "reset") return [box("good", "Everything is as in the beginning", make("p", {}, keep ? `Your changed files are kept in ${keep}.` : "Good luck."))];
  if (keep) return [box("", "Your files from last time", make("p", {}, "They are kept in ", make("code", {}, keep), "."))];
  return [];
}
const start = async level => {
  const now = state.now, other = state.runs && now && !now.solved;
  if (other && !await sure(`"${now.title}" is not solved yet. Stop it, and start another level? Your files are kept.`, "Stop it")) return;
  show("mission"); ask({ action: "start", level, stop: other });
};
const startButton = (words, level, main = true) => make("button", { class: main && "main", disabled: !!busy, onclick: () => start(level) }, words);
const nameOf = id => state.levels.find(l => l.id === id)?.title;

function draw() {
  const { now, runs, next } = state, story = $("story"), actions = $("actions");
  const news = result?.keep || result?.action === "reset" && !result.problem;   // about the files: above the task, as it begins
  const task = now && (now.solved ? undefined : now.tasks.at(-1)), at = now && `${now.id} ${now.done}`;
  story.replaceChildren(...!now ? [make("h1", {}, "Something is broken, and you are on call."), make("p", { class: "about" }, "Nordlys Parcels: three people, one van, one website. You are the one who knows about computers. The company grows, and you keep it up."),
    make("p", {}, "Each level is a real problem in real machines, which run on your computer but cannot harm it. Look around in the terminal, find the cause, repair it, and let the game check your work."), ...outcome()]
    : [make("h1", {}, now.title), make("p", { class: "about" }, `${now.when}. ${now.solved ? "Solved" : `Task ${now.done + 1} of ${now.goals}`}`),
      make("ol", { class: "progress", "aria-hidden": "true" }, Array.from({ length: now.goals }, (_, i) => make("li", { class: i < now.done ? "done" : i === now.done ? "now" : undefined }))),
      ...now.tasks.slice(0, now.solved ? undefined : -1).map(old => make("details", { class: "old" }, make("summary", {}, old.title), make("div", {}, text(old.message), make("p", {}, make("strong", {}, "Your task")), text(old.goal), hints(old)))),
      ...result?.right || news || now.solved ? outcome() : [],
      ...task ? [make("h2", { id: "task" }, task.title), ...text(task.message), make("section", { class: "goal" }, make("h2", {}, "Your task"), ...text(task.goal)), ...!result?.right && !news ? outcome() : [], ...hints(task, true)]
        : [...text(now.end), make("p", {}, make("strong", {}, "Level solved."), " To show somebody:"), make("pre", {}, now.result)]]);
  // While something is done, the steps are where the buttons are otherwise
  if (busy) actions.replaceChildren(steps());
  else if (!now) actions.replaceChildren(make("div", { class: "row" }, next && startButton(`Start with "${nameOf(next)}"`, next), make("button", { onclick: () => show("levels") }, "All levels")));
  else if (now.solved) actions.replaceChildren(make("div", { class: "row" }, next && startButton(`Next: "${nameOf(next)}"`, next), make("button", { onclick: () => show("levels") }, "All levels")));
  else actions.replaceChildren(...log.filter(line => line.note).map(line => make("p", { class: "note" }, line.note)), make("div", { class: "row" },
    runs ? make("button", { class: "main", onclick: () => ask({ action: "check" }) }, "Check my work") : startButton(now.goOn ? "Go on" : "Start again", now.id),
    make("button", { onclick: () => { hinted = true; ask({ action: "hint" }); }, disabled: task.hints.length === task.hintsOf }, task.hints.length === task.hintsOf ? "No more hints" : task.hints.length ? `Next hint (${task.hints.length} of ${task.hintsOf} seen)` : "Give me a hint")));
  if (at !== shownTask) { shownTask = at; if (result?.right) $("result")?.scrollIntoView({ block: "start" }); else story.scrollTop = 0; }
  else if (hinted && task && task.hints.length !== hintsBefore) { hinted = false; [...story.querySelectorAll("details:not(.old)")].at(-1)?.scrollIntoView({ block: "nearest" }); }
  hintsBefore = task?.hints.length;

  $("place").textContent = now ? now.title : ""; $("more").hidden = !runs || !!busy; if (!runs || busy) menu(false);
  $("website").hidden = !(runs && busy !== "start" && now?.website); if (now?.website) $("website").href = now.website;
  drawLevels(); drawMachine();
}
let hinted = false, hintsBefore;

// All levels
function drawLevels() {
  const line = l => {
    const here = state.now?.id === l.id && !state.now.solved, some = `${"★".repeat(l.difficulty)}${"☆".repeat(5 - l.difficulty)}  about ${l.minutes} min, ${l.roles.join(", ")}${l.machines > 1 ? `, ${l.machines} machines with ${2 * l.machines} GB of memory` : ""}`;
    return make("article", { class: "level" }, make("h3", {}, l.title, " ", here ? make("span", { class: "here" }, `you are here, ${l.done} of ${l.goals}`) : l.solved && make("span", { class: "solved" }, "✓ solved")),
      here && state.runs ? make("button", { onclick: () => show("mission") }, "Go there") : startButton(l.solved ? "Play again" : "Start", l.id, false), make("p", {}, `${l.when}. ${some}`), make("p", {}, `You learn: ${l.learn}`));
  };
  $("levels").replaceChildren(make("h1", {}, "Levels"), make("p", { class: "intro" }, "Play the story from the top, or any level that you like."), ...state.levels.filter(l => !l.side).map(line),
    make("h2", {}, "Side jobs: hard, in any order"), make("p", { class: "intro" }, "Other people have computers too. These belong to no story, and expect that you know your way around."), ...state.levels.filter(l => l.side && !l.night).map(line),
    make("h2", {}, "Night shift: for agents, and for people who are still up"), make("p", { class: "intro" }, "Small, and different each time. Knowing the commands is not enough here."), ...state.levels.filter(l => l.night).map(line));
}

// The machine: a terminal for each one that the level has. A shell begins when somebody looks at it
const terminals = new Map(); let chosen = 1, shellsOf;   // chosen: the number of a machine, or "watch" for the dashboard
const colors = { background: "#0b1117", foreground: "#dde6ee", cursor: "#ffc44d", cursorAccent: "#0b1117", selectionBackground: "#35506a", black: "#1e2c39", red: "#ff8f7a", green: "#6fd08c", yellow: "#ffc44d", blue: "#7cc4f5", magenta: "#d3a4f0", cyan: "#6cd3cf", white: "#dde6ee", brightBlack: "#7d93a5", brightRed: "#ffab9b", brightGreen: "#93e3ab", brightYellow: "#ffd685", brightBlue: "#a3d6fa", brightMagenta: "#e2c3f7", brightCyan: "#97e5e2", brightWhite: "#ffffff" };
function open(number) {
  const place = make("div", {}), term = new Terminal({ fontFamily: 'ui-monospace, "JetBrains Mono", Consolas, Menlo, monospace', fontSize: 14, theme: colors, cursorBlink: true, scrollback: 5000 }), fit = new FitAddon.FitAddon(), it = { term, fit, place, number };
  $("terminals").append(place); term.loadAddon(fit); term.open(place); terminals.set(number, it);
  term.onData(data => { if (it.socket?.readyState === 1) it.socket.send(new TextEncoder().encode(data)); else if (it.ended && data === "\r") connect(it); });
  term.onBinary(data => { if (it.socket?.readyState === 1) it.socket.send(Uint8Array.from(data, c => c.charCodeAt(0))); });
  term.onResize(({ cols, rows }) => { if (it.socket?.readyState === 1) it.socket.send(`${cols}x${rows}`); });
  // As in other terminals: Ctrl+Shift+C and V, as Ctrl+C means something else there
  term.attachCustomKeyEventHandler(event => {
    if (event.type !== "keydown" || !event.ctrlKey || !event.shiftKey || !["KeyC", "KeyV"].includes(event.code)) return true;
    event.preventDefault(); if (event.code === "KeyC") navigator.clipboard.writeText(term.getSelection()); else navigator.clipboard.readText().then(clip => term.paste(clip), () => {}); return false;
  });
  return it;
}
function connect(it) {
  it.ended = false; it.fit.fit();
  if (!it.socket) {
    const lines = [""], say = `You are root in ${state.now.machines > 1 ? `machine ${it.number} of ${state.now.machines}` : "the machine"}: this is what "npx still-up shell" opens. The folder here, /mnt/host, is ${state.now.dir} on your computer. "docker ps" shows what runs, and "task" your task.`;
    for (const word of say.split(" ")) if (lines.at(-1) && lines.at(-1).length + word.length + 1 > it.term.cols) lines.push(word); else lines[lines.length - 1] += `${lines.at(-1) && " "}${word}`;
    it.term.write(`\x1b[2m${lines.join("\r\n")}\x1b[0m\r\n\r\n`);
  }
  const socket = it.socket = new WebSocket(`ws://${location.host}/shell/${state.now.machines > 1 ? it.number : 0}?${it.term.cols}x${it.term.rows}`, key); socket.binaryType = "arraybuffer";
  socket.onmessage = ({ data }) => it.term.write(new Uint8Array(data));
  socket.onclose = () => { if (it.socket !== socket) return; it.ended = true; it.term.write("\r\n\x1b[2mThe shell has ended. Press Enter for a new one.\x1b[0m\r\n"); };
}
const closeAll = () => { for (const it of terminals.values()) { const { socket } = it; it.socket = undefined; socket?.close(); it.term.dispose(); it.place.remove(); } terminals.clear(); };
const fitAll = () => { for (const it of terminals.values()) if (it.number === chosen && it.place.offsetWidth) it.fit.fit(); };
new ResizeObserver(fitAll).observe($("terminals"));
// What is drawn again keeps the focus and the place in a list
function drawMachine() {
  const name = document.activeElement?.dataset.key, places = [...$("machine").querySelectorAll("ol[data-key]")].map(it => [it.dataset.key, it.scrollTop]), find = key => $("machine").querySelector(`[data-key="${CSS.escape(key)}"]`);
  drawAll();
  if (name && document.activeElement === body) find(name)?.focus();
  for (const [key, top] of places) if (top) { const it = find(key); if (it) it.scrollTop = top; }
}
function drawAll() {
  // The machine cannot be used while it starts or goes back, but it can during a check
  const { now, runs } = state, up = runs && now && !["start", "stop", "reset"].includes(busy), of = up ? now.id : undefined;
  if (of !== shellsOf) { closeAll(); shellsOf = of; chosen = 1; }
  const board = up && now.watch.length > 0 && chosen === "watch"; watchFor(up && now.watch.length > 0 && (board || keep));
  $("terminals").hidden = !up || board; $("off").hidden = !!up; $("watch").hidden = !board;
  if (!up) {
    $("tabs").replaceChildren();
    return $("off").replaceChildren(make("div", {}, busy ? make("p", {}, { start: "Your machine is starting. Meanwhile, read what has happened.", stop: "The machine is stopping.", reset: "The machine goes back to the beginning." }[busy] ?? "") : make("p", {}, now && !now.solved ? "The machine does not run." : "Your machine will be here."),
      !busy && now && !now.solved && startButton(now.goOn ? "Go on" : "Start again", now.id)));
  }
  const tab = (name, value, ...more) => make("button", { role: "tab", "data-key": `tab-${value}`, "aria-selected": String(value === chosen), onclick: () => { chosen = value; drawMachine(); terminals.get(chosen)?.term.focus(); } }, name, ...more);
  $("tabs").replaceChildren(...now.machines > 1 || now.watch.length ? [...Array.from({ length: now.machines }, (_, i) => tab(now.machines > 1 ? `Machine ${i + 1}` : "Terminal", i + 1)), now.watch.length > 0 && tab("Dashboard", "watch", keep && lamp())].filter(Boolean) : []);
  if (board) return drawWatch();
  const isNew = !terminals.has(chosen), it = terminals.get(chosen) ?? open(chosen);
  for (const other of terminals.values()) other.place.classList.toggle("shown", other === it);
  if (isNew) { connect(it); if (body.dataset.view !== "levels") it.term.focus(); } else fitAll();
}

// The dashboard: what a visitor gets, who comes every few seconds. It knows the symptom, and never the cause
let seen = [], seenOf, asked, keep = false; try { keep = localStorage.getItem("keep") === "yes"; } catch { /* then not */ }
const watchFor = on => { if (asked !== on && game?.readyState === 1) { asked = on; ask({ action: "watch", on }); } };
const last = () => state.now.watch.map((_, i) => seenOf === state.now.id ? seen[i]?.at(-1) : undefined), wait = ms => ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
function lamp() { const all = last(), known = all.filter(Boolean); return known.length > 0 && make("span", { class: `lamp ${known.every(one => one.ok) ? "ok" : "bad"}` }, known.every(one => one.ok) ? " ✓" : " ✗"); }
const PLOT = 56, svg = (tag, about, ...inside) => { const it = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [name, value] of Object.entries(about)) it.setAttribute(name, value); it.append(...inside); return it; };
// One column for each answer, as high as the wait for it. Where nothing good came, a cross stands on the line
function strip(list, top, name) {
  const wide = 9, many = 60, box = svg("svg", { viewBox: `0 0 ${many * wide} ${PLOT + 12}`, role: "img", "aria-label": `${name}: the last ${list.length} answers, ${list.filter(one => !one.ok).length} of them bad` });
  box.append(svg("line", { x1: 0, x2: many * wide, y1: PLOT + .5, y2: PLOT + .5, class: "base" }), svg("line", { x1: 0, x2: many * wide, y1: 4.5, y2: 4.5, class: "grid" }));
  list.forEach((one, i) => {
    const x = (many - list.length + i) * wide + 1, high = Math.max(2, Math.min(1, one.ms / top) * (PLOT - 4)), r = Math.min(3, high), y = PLOT - high, w = wide - 2;
    const mark = one.ok ? svg("path", { class: "good", d: `M${x} ${PLOT}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${PLOT}Z` }) : svg("path", { class: "bad", d: `M${x} ${PLOT - 9}l${w} 7m0 -7l${-w} 7` });
    box.append(svg("g", { class: "one", "data-i": i }, mark, svg("rect", { x: x - 1, y: 0, width: wide, height: PLOT + 12, class: "hit" })));
  });
  return box;
}
const clock = at => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), words = one => `${clock(one.at)}: ${one.ok ? `answered in ${wait(one.ms)}` : one.what}`;
function drawWatch() {
  const open = new Set([...document.querySelectorAll("#watch details[open]")].map(it => it.dataset.name)), all = seenOf === state.now.id ? seen : [];
  // One scale for everything, so that the strips can be compared
  const longest = Math.max(100, ...all.flat().filter(one => one.ok).map(one => one.ms)), top = [100, 200, 500, 1000, 2000, 5000, 10000].find(step => step >= longest) ?? 10000;
  $("watch").replaceChildren(make("header", {}, make("h2", {}, "What a visitor gets"), make("p", {}, `Somebody asks every five seconds${busy === "check" ? ", but waits during the check" : ""}. They see whether an answer comes, and not whether it is right.`)),
    ...state.now.watch.map((name, i) => {
      const list = all[i] ?? [], now = list.at(-1), good = list.filter(one => one.ok), middle = good.map(one => one.ms).sort((a, b) => a - b)[good.length >> 1], tip = make("p", { class: "tip" }, now ? words(now) : "");
      const box = make("section", { class: "seen" }, make("h3", {}, name),
        make("p", { class: "status" }, now ? make("span", { class: `lamp ${now.ok ? "ok" : "bad"}` }, now.ok ? "✓ " : "✗ ") : "", now ? now.ok ? "answers" : now.what : "waiting for the first answer"),
        make("dl", {}, make("div", {}, make("dt", {}, "Good answers"), make("dd", {}, list.length ? `${good.length} of ${list.length}` : "–")), make("div", {}, make("dt", {}, "Usual wait"), make("dd", {}, middle === undefined ? "–" : wait(middle)))),
        make("div", { class: "plot" }, make("span", { class: "top" }, wait(top)), strip(list, top, name)), tip,
        make("details", { "data-name": name, open: open.has(name) }, make("summary", { "data-key": `open-${i}` }, "As a list"), make("ol", { "data-key": `list-${i}` }, [...list].reverse().map(one => make("li", {}, words(one))))));
      const point = event => { const one = event.target.closest?.(".one"); tip.textContent = one ? words(list[one.dataset.i]) : now ? words(now) : ""; };
      box.querySelector(".plot").addEventListener("pointerover", point); box.querySelector(".plot").addEventListener("pointerleave", point); return box;
    }),
    make("label", { class: "keep" }, make("input", { type: "checkbox", "data-key": "keep", checked: keep, onchange: event => { keep = event.target.checked; try { localStorage.setItem("keep", keep ? "yes" : "no"); } catch { /* then not */ } drawMachine(); } }), " Go on while I use the terminal. The tab then shows ✓ or ✗."));
}

// The menu of the machine
function menu(open) { $("menu").hidden = !open; $("more").setAttribute("aria-expanded", String(open)); }
$("more").addEventListener("click", () => menu($("menu").hidden));
document.addEventListener("click", event => { if (!$("menu").contains(event.target) && event.target !== $("more")) menu(false); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("menu").hidden) { menu(false); $("more").focus(); } });
$("reset").addEventListener("click", async () => { menu(false); if (await sure("Go back to the beginning of this level? Your changed files are kept in another folder.", "Go back")) ask({ action: "reset" }); });
$("stop").addEventListener("click", async () => { menu(false); if (await sure(state.now?.goOn || state.now?.solved ? "Stop the machine? Your files stay." : `Stop the machine? This level then begins again next time${state.now?.night ? ", in another night with other things wrong" : ""}. Your files are kept.`, "Stop it")) ask({ action: "stop" }); });

// How wide the task is
const width = percent => { const wide = `${Math.min(70, Math.max(20, percent)).toFixed(1)}%`; document.documentElement.style.setProperty("--wide", wide); try { localStorage.setItem("wide", wide); } catch { /* then not */ } };
try { const wide = localStorage.getItem("wide"); if (wide) width(parseFloat(wide)); } catch { /* then not */ }
$("divider").addEventListener("pointerdown", event => { const move = event => width(event.clientX / innerWidth * 100), line = $("divider"); line.setPointerCapture(event.pointerId); line.addEventListener("pointermove", move); line.addEventListener("lostpointercapture", () => line.removeEventListener("pointermove", move), { once: true }); });
$("divider").addEventListener("keydown", event => { const by = { ArrowLeft: -2, ArrowRight: 2 }[event.key]; if (by) width(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--wide")) + by); });

function hello() {
  game = new WebSocket(`ws://${location.host}/game`, key); asked = undefined;
  game.onmessage = ({ data }) => {
    const message = JSON.parse(data); $("lost").hidden = true;
    if (message.type === "log") { if (message.busy && !busy) { result = undefined; if (message.busy !== "check") show(body.dataset.view === "levels" ? "mission" : body.dataset.view); } ({ busy, log } = message); }
    else if (message.type === "state") state = message;
    else if (message.type === "seen") { ({ seen, id: seenOf } = message); if (state) drawMachine(); return; }
    else if (message.type === "result") { busy = undefined; ({ log } = message); result = message; shownTask = message.right ? undefined : shownTask; if (message.action === "check" && matchMedia("(max-width: 800px)").matches) show("mission"); }
    if (state) draw();
    if (message.type === "result" && (message.wrong || message.problem)) $("result")?.scrollIntoView({ block: "nearest" });
  };
  game.onclose = () => { $("lost").hidden = false; setTimeout(hello, 2000); };
}
show("mission"); hello();
