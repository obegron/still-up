"use strict";
// The page of the game. It only shows what the server (web.mjs) says, and asks it for things
const $ = id => document.getElementById(id), body = document.body, key = location.hash.slice(1);
// make("p", { class: "note" }, "text", element, ...). Texts are always texts, never HTML
function make(tag, about = {}, ...inside) {
  const it = document.createElement(tag);
  for (const [name, value] of Object.entries(about)) if (name.startsWith("on")) it.addEventListener(name.slice(2), value); else if (value === true) it.setAttribute(name, ""); else if (value !== undefined && value !== false) it.setAttribute(name, value);
  it.append(...inside.flat(Infinity).filter(part => part !== undefined && part !== false && part !== "")); return it;
}
const text = paragraphs => paragraphs.map(({ block, parts }) => block ? make("pre", {}, parts[0].code) : make("p", {}, parts.map((part, i) => part.who ? [make("span", { class: "who" }, part.who), parts[i + 1]?.text?.startsWith(",") ? "" : ": "] : part.code ? make("code", {}, part.code) : part.text)));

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
        : [...text(now.end), make("p", {}, make("strong", {}, "Level solved."), ` Hints: ${now.hints}.${now.failed === undefined || now.failed === null ? "" : ` Failed calls: ${now.failed}.`}`)]]);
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
    make("h2", {}, "Side jobs: hard, in any order"), make("p", { class: "intro" }, "Other people have computers too. These belong to no story, and expect that you know your way around."), ...state.levels.filter(l => l.side).map(line));
}

// The machine: a terminal for each one that the level has. A shell begins when somebody looks at it
const terminals = new Map(); let chosen = 1, shellsOf;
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
    const lines = [""], say = `You are root in ${state.now.machines > 1 ? `machine ${it.number} of ${state.now.machines}` : "the machine"}: this is what "npx still-up shell" opens. The folder here is ${state.now.dir} on your computer. "docker ps" shows what runs, and "task" your task.`;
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
function drawMachine() {
  // The machine cannot be used while it starts or goes back, but it can during a check
  const { now, runs } = state, up = runs && now && !["start", "stop", "reset"].includes(busy), of = up ? now.id : undefined;
  if (of !== shellsOf) { closeAll(); shellsOf = of; chosen = 1; }
  $("terminals").hidden = !up; $("off").hidden = !!up;
  if (!up) {
    $("tabs").replaceChildren();
    return $("off").replaceChildren(make("div", {}, busy ? make("p", {}, { start: "Your machine is starting. Meanwhile, read what has happened.", stop: "The machine is stopping.", reset: "The machine goes back to the beginning." }[busy] ?? "") : make("p", {}, now && !now.solved ? "The machine does not run." : "Your machine will be here."),
      !busy && now && !now.solved && startButton(now.goOn ? "Go on" : "Start again", now.id)));
  }
  $("tabs").replaceChildren(...now.machines > 1 ? Array.from({ length: now.machines }, (_, i) => make("button", { role: "tab", "aria-selected": String(i + 1 === chosen), onclick: () => { chosen = i + 1; drawMachine(); terminals.get(chosen).term.focus(); } }, `Machine ${i + 1}`)) : []);
  const isNew = !terminals.has(chosen), it = terminals.get(chosen) ?? open(chosen);
  for (const other of terminals.values()) other.place.classList.toggle("shown", other === it);
  if (isNew) { connect(it); if (body.dataset.view !== "levels") it.term.focus(); } else fitAll();
}

// The menu of the machine
function menu(open) { $("menu").hidden = !open; $("more").setAttribute("aria-expanded", String(open)); }
$("more").addEventListener("click", () => menu($("menu").hidden));
document.addEventListener("click", event => { if (!$("menu").contains(event.target) && event.target !== $("more")) menu(false); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("menu").hidden) { menu(false); $("more").focus(); } });
$("reset").addEventListener("click", async () => { menu(false); if (await sure("Go back to the beginning of this level? Your changed files are kept in another folder.", "Go back")) ask({ action: "reset" }); });
$("stop").addEventListener("click", async () => { menu(false); if (await sure(state.now?.goOn || state.now?.solved ? "Stop the machine? Your files stay." : "Stop the machine? This level then begins again next time. Your files are kept.", "Stop it")) ask({ action: "stop" }); });

// How wide the task is
const width = percent => { const wide = `${Math.min(70, Math.max(20, percent)).toFixed(1)}%`; document.documentElement.style.setProperty("--wide", wide); try { localStorage.setItem("wide", wide); } catch { /* then not */ } };
try { const wide = localStorage.getItem("wide"); if (wide) width(parseFloat(wide)); } catch { /* then not */ }
$("divider").addEventListener("pointerdown", event => { const move = event => width(event.clientX / innerWidth * 100), line = $("divider"); line.setPointerCapture(event.pointerId); line.addEventListener("pointermove", move); line.addEventListener("lostpointercapture", () => line.removeEventListener("pointermove", move), { once: true }); });
$("divider").addEventListener("keydown", event => { const by = { ArrowLeft: -2, ArrowRight: 2 }[event.key]; if (by) width(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--wide")) + by); });

function hello() {
  game = new WebSocket(`ws://${location.host}/game`, key);
  game.onmessage = ({ data }) => {
    const message = JSON.parse(data); $("lost").hidden = true;
    if (message.type === "log") { if (message.busy && !busy) { result = undefined; if (message.busy !== "check") show(body.dataset.view === "levels" ? "mission" : body.dataset.view); } ({ busy, log } = message); }
    else if (message.type === "state") state = message;
    else if (message.type === "result") { busy = undefined; ({ log } = message); result = message; shownTask = message.right ? undefined : shownTask; if (message.action === "check" && matchMedia("(max-width: 800px)").matches) show("mission"); }
    if (state) draw();
    if (message.type === "result" && (message.wrong || message.problem)) $("result")?.scrollIntoView({ block: "nearest" });
  };
  game.onclose = () => { $("lost").hidden = false; setTimeout(hello, 2000); };
}
show("mission"); hello();
