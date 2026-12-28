// Stands in for the computer of the organiser. ORGANISER.md describes it. Leave it as it is: in real life it is not ours.
import fs from "node:fs";
import http from "node:http";

const file = "/data/sold.json", load = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return { left: 1000, sold: [] }; } };
let state = load(), busy = 0;
const save = () => fs.writeFileSync(file, JSON.stringify(state)), pause = ms => new Promise(done => setTimeout(done, ms));
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), id = url.searchParams.get("id") ?? "", answer = (status, text) => res.writeHead(status).end(`${text}\n`);
  if (url.pathname === "/practice") { state = { left: Number(url.searchParams.get("left")), sold: [] }; save(); return answer(200, "new tickets"); }   // for the rehearsal only
  if (url.pathname === "/all") return answer(200, JSON.stringify(state));
  if (busy >= 5) return answer(503, "busy");
  busy++;
  try {
    if (url.pathname === "/left") { await pause(500); return answer(200, state.left); }
    if (url.pathname === "/order") { await pause(20); return state.sold.includes(id) ? answer(200, "sold") : answer(404, "no such order"); }
    if (url.pathname === "/sell" && req.method === "POST" && id) {
      await pause(150); const yes = state.left > 0; if (yes) { state.left--; state.sold.push(id); save(); }
      await pause(150); return yes ? answer(200, "sold") : answer(409, "no tickets left");
    }
    answer(404, "no such page");
  } finally { busy--; }
}).listen(4000, () => console.log("the organiser is ready"));
