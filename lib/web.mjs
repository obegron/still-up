// The game in a browser: the task at the left, and a terminal in the machine at the right. The page asks for things over a WebSocket,
// and hears about everything that happens, also in a terminal elsewhere. Only this computer can open it, and only with its secret key.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";
import * as game from "./game.mjs";
import { paragraphs } from "./markup.mjs";
import * as state from "./state.mjs";
import { Problem, say } from "./text.mjs";
import * as vm from "./vm.mjs";
import { watch } from "./watch.mjs";

const { resolve } = createRequire(import.meta.url);
const own = name => fileURLToPath(new URL(`page/${name}`, import.meta.url));
const types = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8", ".webp": "image/webp" };

const portraits = new Map();
for (const name of fs.readdirSync(own("portraits"), { recursive: true })) {
  if (name.endsWith(".webp")) portraits.set("/portraits/" + name.split(path.sep).join("/"), own("portraits/" + name));
}

function dialogue(text, expressions) {
  const lines = paragraphs(text, expressions);
  for (const { parts } of lines) {
    const speaker = parts[0];
    if (!speaker.who) continue;
    const id = speaker.who.toLowerCase().normalize("NFD").replace(/\p{M}|\./gu, "").replaceAll(" ", "-");
    const base = `/portraits/${id}/`;
    const portrait = base + (speaker.expression ?? "neutral") + ".webp";
    if (portraits.has(portrait)) speaker.portrait = portrait;
    else if (portraits.has(base + "neutral.webp")) speaker.portrait = base + "neutral.webp";
  }
  return lines;
}

const about = (l, all) => ({ id: l.id, title: l.title, when: l.when, side: !!l.side, difficulty: l.difficulty, minutes: l.minutes, roles: l.roles, learn: l.learn, machines: l.machines ?? 1,
  goals: l.goals.length, done: all.levels[l.id]?.done?.length ?? 0, solved: !!all.levels[l.id]?.solved });
// What the page may know. It gets no hint that nobody has asked for, and nothing about the tasks to come but how many there are
export function view(every, all, runs) {
  const lvl = every.find(l => l.id === all.playing), mine = lvl && all.levels[lvl.id];
  const now = mine?.done && {
    ...about(lvl, all), dir: mine.dir, website: lvl.port && !lvl.kubernetes && !mine.portTaken ? `http://127.0.0.1:${lvl.port}/` : undefined, solved: game.solved(lvl, mine), goOn: !!(mine.started && lvl.repairedInFiles),
    tasks: lvl.goals.slice(0, mine.done.length + 1).map(goal => ({ title: goal.title, message: dialogue(goal.message, goal.expressions), goal: paragraphs(goal.goal), hints: goal.hints.slice(0, mine.hints[goal.id] ?? 0).map(hint => paragraphs(hint)), hintsOf: goal.hints.length })),
    end: game.solved(lvl, mine) ? dialogue(lvl.end, lvl.endExpressions) : undefined, watch: lvl.watch?.map(({ name }) => name) ?? [], hints: Object.values(mine.hints).reduce((a, b) => a + b, 0), failed: mine.failed, callers: lvl.callers,
  };
  return { type: "state", runs, now, next: game.nextLevel(every, all)?.id, levels: every.map(l => about(l, all)) };
}

export async function serve() {
  const assets = new Map(Object.entries({ "/": own("index.html"), "/app.js": own("app.js"), "/style.css": own("style.css"), "/icon.svg": own("icon.svg"),
    "/xterm.js": resolve("@xterm/xterm"), "/xterm.css": resolve("@xterm/xterm/css/xterm.css"), "/fit.js": resolve("@xterm/addon-fit") }));
  const every = await game.catalogue(), token = randomBytes(24).toString("hex"), pages = new Set(), shells = new Set();
  for (const [url, file] of portraits) assets.set(url, file);
  let busy, log = [], runs = false, last = "";

  const server = http.createServer((req, res) => {
    const file = assets.get(req.url);
    if (req.headers.host !== host || req.method !== "GET") return res.writeHead(403).end();
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": types[path.extname(file)], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": `default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src ws://${host}; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'` }).end(fs.readFileSync(file));
  });
  const tell = message => { for (const page of pages) if (page.readyState === 1) page.send(JSON.stringify(message)); };
  // The state goes to the pages when it is another one than before
  async function look({ always } = {}) {
    runs = await vm.running().catch(() => runs);
    const text = JSON.stringify(view(every, state.load(), runs));
    if (always || text !== last) { last = text; tell(JSON.parse(text)); }
    dashboard();
  }
  // What happens now, line by line: { text, seconds } or { text, failed }, and notes
  const add = line => { log.push(line); tell({ type: "log", busy, log }); return line; };
  const ui = {
    async step(text, work) {
      const from = Date.now(), line = add({ text });
      try { const result = await work(); line.seconds = Math.round((Date.now() - from) / 1000); return result; }
      catch (error) { line.failed = true; throw error; }
      finally { line.detail = undefined; tell({ type: "log", busy, log }); }
    },
    note: text => add({ note: text }),
    progress(text) { if (log.length) log.at(-1).detail = text; tell({ type: "log", busy, log }); },
  };
  const actions = {
    async start({ level, stop }) {
      if (stop && await vm.running()) await game.stop(ui);
      const { keep } = await game.start({ wish: level }, ui); return { keep };
    },
    async check() { const { wrong, right, failed, next, lvl } = await game.check(ui); return { wrong: wrong?.map(text => paragraphs(text)), right: right && paragraphs(right), failed, callers: lvl.callers, next }; },
    async reset() { const { keep } = await game.reset(ui); return { keep }; },
    async stop() { await game.stop(ui); return {}; },
  };
  async function act({ action, ...wish }) {
    if (action === "hint") { try { await game.hint(); } catch (error) { if (!(error instanceof Problem)) throw error; } return look(); }
    if (!Object.hasOwn(actions, action) || busy) return;
    busy = action; log = []; tell({ type: "log", busy, log }); if (action === "start" || action === "reset") seen = []; dashboard();
    let result;
    try { result = await actions[action](wish); }
    catch (error) { result = { problem: error instanceof Problem ? error.message : `Something went wrong in the game itself: ${error.message}` }; if (!(error instanceof Problem)) console.error(error); }
    busy = undefined; await look({ always: true }); tell({ type: "result", action, log, ...result });
  }

  // The visitor of the dashboard only comes while a page wants to see it. What it has seen stays until the level begins again
  let seen = [], watched, stopWatching;
  function dashboard() {
    const all = state.load(), id = runs && !["start", "stop", "reset"].includes(busy) && [...pages].some(page => page.watches) ? all.playing : undefined;
    if (id === watched) return;
    stopWatching?.(); stopWatching = undefined; watched = id;
    const lvl = every.find(l => l.id === id); if (!lvl?.watch) return;
    if (seen.id !== id) { seen = lvl.watch.map(() => []); seen.id = id; }
    stopWatching = watch(lvl, ({ which, ...came }) => { seen[which].push(came); if (seen[which].length > 60) seen[which].shift(); tell({ type: "seen", id, seen }); });
  }

  // A shell in the machine. The page sends keys as bytes, and its size as text. What comes before the shell is open waits for it
  async function shell(socket, { on, columns, rows }) {
    let terminal; const early = [];
    const heard = (data, binary) => {
      if (!terminal) return void early.push([data, binary]);
      if (binary) return void terminal.write(data);
      const [columns, rows] = String(data).split("x").map(Number);
      if ([columns, rows].every(n => Number.isInteger(n) && n > 0 && n < 2000)) terminal.resize(columns, rows);
    };
    socket.on("message", heard).on("close", () => terminal?.destroy());
    try { terminal = await vm.terminal({ on, columns, rows }); }
    catch (error) { if (socket.readyState === 1) socket.send(Buffer.from(`${error.message}\r\n`)); return socket.close(1011); }
    if (socket.readyState !== 1) return terminal.destroy();
    shells.add(terminal);
    terminal.on("data", bytes => { if (socket.readyState !== 1) return; terminal.pause(); socket.send(bytes, () => terminal.resume()); })   // no faster than the page can read
      .on("error", () => {}).on("close", () => { shells.delete(terminal); socket.close(1000, "The shell has ended"); });
    early.forEach(args => heard(...args));
  }

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  server.on("upgrade", (req, socket, head) => {
    const terminal = /^\/shell\/(\d)\?(\d{1,3})x(\d{1,3})$/.exec(req.url);
    if (req.headers.host !== host || req.headers.origin !== `http://${host}` || req.headers["sec-websocket-protocol"] !== token || !(terminal || req.url === "/game")) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, page => {
      page.on("error", () => page.terminate());
      if (terminal) return shell(page, { on: Number(terminal[1]) || undefined, columns: Number(terminal[2]) || 80, rows: Number(terminal[3]) || 24 });
      pages.add(page); page.on("close", () => { pages.delete(page); dashboard(); });
      page.on("message", text => { let wish; try { wish = JSON.parse(text); } catch { return page.close(1007); }
        if (wish?.action === "watch") { page.watches = !!wish.on; if (seen.id) page.send(JSON.stringify({ type: "seen", id: seen.id, seen })); return dashboard(); }
        act(wish).catch(error => console.error(error)); });
      page.send(JSON.stringify({ type: "log", busy, log })); look({ always: true });
    });
  });
  // The game can go on in a terminal, too: its state is in a file, and the machine can be stopped by others
  const timers = [setInterval(() => { try { const { mtimeMs } = fs.statSync(state.file); if (mtimeMs !== timers.at) { timers.at = mtimeMs; if (pages.size) look(); } } catch { /* nothing was played yet */ } }, 1000), setInterval(() => { if (pages.size && !busy) look(); }, 10000)];
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const host = `127.0.0.1:${server.address().port}`;
  return {
    url: `http://${host}/#${token}`,
    async close() {
      timers.forEach(clearInterval); stopWatching?.(); for (const terminal of shells) terminal.destroy();
      for (const socket of sockets.clients) socket.terminate();
      server.close(); server.closeAllConnections();
    },
    // A check that has moved the clock must be able to put it back
    async idle() { while (busy) await new Promise(done => setTimeout(done, 100)); },
    get busy() { return busy; },
  };
}

function browsers() {
  const env = process.env;
  if (env.TINYDOCK_BROWSER) return [env.TINYDOCK_BROWSER];
  if (process.platform === "win32") return ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].flatMap(file => [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map(root => path.join(root, file)));
  if (process.platform === "darwin") return ["Google Chrome", "Microsoft Edge", "Chromium", "Brave Browser"].map(name => `/Applications/${name}.app/Contents/MacOS/${name}`);
  return ["google-chrome-stable", "google-chrome", "microsoft-edge", "chromium", "chromium-browser", "brave"];
}
// A window without an address bar. The address has the key in it, and everybody on this computer can see the arguments of a program: so it goes by way of a file
async function openWindow(url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-page-")), file = path.join(dir, "open.html"), tidy = () => fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(file, `<!doctype html><title>Still Up</title><script>location.replace(${JSON.stringify(url)})</script>`, { mode: 0o600 });
  process.once("exit", tidy); setTimeout(tidy, 60000).unref();
  for (const program of browsers()) {
    const child = spawn(program, [`--app=${pathToFileURL(file).href}`, "--window-size=1280,820"], { detached: true, stdio: "ignore" });
    try { await once(child, "spawn"); child.unref(); return true; } catch { /* the next one */ }
  }
  return false;
}

export async function main({ window } = {}) {
  const page = await serve();
  if (window && await openWindow(page.url)) say("The game is open in a window of its own. This is its address, if you need it:");
  else say(window ? "There is no Chrome, Edge or Brave here for a window of its own. Open this in your browser:" : "Open this in your browser:");
  console.log(`\n  ${page.url}\n`);
  say("Keep the address to yourself: whoever has it can use the machine. Ctrl+C ends the page, and the machine runs on. The other commands work beside it, in another terminal.");
  await new Promise(done => { process.once("SIGINT", done); process.once("SIGTERM", done); });
  if (page.busy) { say("\nThe game is still busy. The page ends when that is done."); await page.idle(); }
  await page.close();
}
