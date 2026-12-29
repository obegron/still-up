// SPOILERS for the level hello, which is played here through the page, without a browser: over its WebSockets
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { failed } from "./player.mjs";

const bin = fileURLToPath(new URL("../bin/still-up.mjs", import.meta.url)), sleep = ms => new Promise(done => setTimeout(done, ms));
export async function page(p) {
  const ok = (what, good, more = "") => good ? console.log(`ok   page: ${what}`) : failed(`page: ${what} ${JSON.stringify(more)?.slice(0, 900)}`);
  const child = spawn(process.execPath, [bin, "--web"], { env: { ...p.env, HOME: p.home, USERPROFILE: p.home } }); let out = ""; child.stdout.on("data", d => out += d); child.stderr.on("data", d => out += d);
  const ended = new Promise(done => child.on("close", done));
  try {
    const until = async (what, look, seconds = 300) => { const end = Date.now() + seconds * 1e3; for (let got; Date.now() < end; await sleep(50)) if ((got = look())) return got; throw new Error(`${what} did not come. ${out}`); };
    const [, url, host, token] = await until("the address", () => /(http:\/\/(127\.0\.0\.1:\d+)\/)#(\w+)/.exec(out), 20);
    const connect = (path, key = token, origin = `http://${host}`) => new Promise(done => { const ws = new WebSocket(`ws://${host}${path}`, key, { origin }); ws.on("open", () => done(ws)).on("error", () => done()); });
    ok("needs its key", !await connect("/game", "0".repeat(48)) && !await connect("/shell/0?80x24", "0".repeat(48))); ok("not for other websites", !await connect("/game", token, "http://example.com"));
    ok("another host name", (await new Promise(done => import("node:http").then(http => http.get({ host: "127.0.0.1", port: host.split(":")[1], headers: { host: "example.com" } }, r => { r.resume(); done(r.statusCode); })))) === 403);
    for (const [file, type] of [["", "text/html"], ["app.js", "text/javascript"], ["style.css", "text/css"], ["xterm.js", "text/javascript"], ["xterm.css", "text/css"], ["fit.js", "text/javascript"], ["icon.svg", "image/svg"]]) { const answer = await fetch(url + file); if (!answer.ok || !answer.headers.get("content-type").startsWith(type)) failed(`page: ${file} ${answer.status}`); }

    const game = await connect("/game"); let state, result, seen = [], log = [];
    game.on("message", text => { const m = JSON.parse(text); if (m.type === "state") state = m; else if (m.type === "result") result = m; else if (m.type === "seen") seen = m.seen; else log = m.log; });
    const act = async (action, more) => { result = undefined; game.send(JSON.stringify({ action, ...more })); return until(action, () => result); };
    await until("the state", () => state); ok("nothing played yet", !state.now && !state.runs && state.next === "hello" && state.levels.length > 20, state.now);
    const began = await act("start", { level: "hello" }); ok("start", !began.problem && state.runs && state.now.tasks.length === 1 && began.log.every(line => line.note || line.seconds !== undefined), [began, out]);
    ok("tells no hint and no later task", state.now.tasks[0].hints.length === 0 && !JSON.stringify(state).includes("And tonight"));

    const shell = async on => { const ws = await connect(`/shell/${on}?90x20`); let text = ""; ws.on("message", d => text += d); return { ws, get text() { return text; }, type: keys => ws.send(Buffer.from(keys)), see: (what, pattern) => until(what, () => pattern.exec(text), 20) }; };
    const one = await shell(0); one.type("stty size; task\r"); await one.see("the size", /20 90/); ok("task in the machine", await one.see("the task", /1\. The website is gone[^]*Your task: /));
    one.ws.send("50x12"); await sleep(500); one.type("stty size\r"); ok("another size", await one.see("the new size", /12 50/));
    one.type("yes blåbær | head -n 200000 | tail -n 1 | tr a-z A-Z; seq 1 60000; echo done-$((40+2))\r"); ok("very much output", await one.see("the end", /60000\r\n[^]*done-42/));

    const look = on => game.send(JSON.stringify({ action: "watch", on })), newest = () => seen[0]?.at(-1);
    look(true); ok("the visitor gets nothing", (await until("the visitor", newest, 20)).what === "no connection", seen); look(false);
    ok("not yet", (await act("check")).wrong?.length === 1, result);
    await p.expect("a hint in a terminal", ["hint"], 0, /Hint 1 of/); ok("the page sees it", await until("the hint", () => state.now.tasks[0].hints.length === 1, 10));
    game.send(JSON.stringify({ action: "hint" })); ok("a hint on the page", await until("the second hint", () => state.now.tasks[0].hints.length === 2, 10));
    one.type("docker start www; sleep 2; echo up-$((1+1))\r"); await one.see("the start", /up-2/);
    result = undefined; game.send(JSON.stringify({ action: "check" })); await until("the check", () => log.at(-1)?.text.startsWith("Checking"), 10); await p.expect("only one at a time", ["check"], 1, /busy in another window/);
    await until("the result", () => result); ok("right", result.right && result.next && state.now.done === 1 && state.now.tasks.length === 2, result);
    one.type("docker start www; docker update --restart unless-stopped www; echo up-$((1+2))\r"); await one.see("the change", /up-3/);
    look(true); await until("a good answer", () => newest()?.ok, 20); look(false); await sleep(2500);
    one.type("n=$(docker logs www 2>&1 | wc -l); sleep 7; echo came-$(($(docker logs www 2>&1 | wc -l) - n))\r"); ok("the visitor is gone when nobody looks", await one.see("the count", /came-\d+/) && /came-0/.test(one.text), one.text.slice(-300));
    ok("solved", (await act("check")).right && !result.next && state.now.solved && state.now.end.length > 0 && state.next === "office", result);
    ok("back to the beginning", !(await act("reset")).problem && state.now.done === 0 && !state.now.solved, result);
    const two = await shell(0); two.type("docker ps -aq | wc -l; exit\r"); await until("the end of the shell", () => two.ws.readyState === 3, 20); ok("a shell ends", /1\r\n/.test(two.text), two.text);
    ok("another level needs a stop", /runs already/.test((await act("start", { level: "office" })).problem), result);
    ok("stop", !(await act("stop")).problem && !state.runs, result);
    child.kill("SIGINT"); ok("Ctrl+C", await Promise.race([ended, sleep(10000).then(() => "too late")]) === 0, out);
  } finally { child.kill(); }
}
