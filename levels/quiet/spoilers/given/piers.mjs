// The harbour with its piers, for a model:   node piers.mjs model.json 8062
// PIERS.md tells how to talk with it. GET /history has all that has happened
import fs from "node:fs";
import http from "node:http";

const [file, port = 8062] = process.argv.slice(2), { piers, boats, trouble = {} } = JSON.parse(fs.readFileSync(file, "utf8"));
let version = 1, requests = 0, moves = 0; const history = [];
const pier = name => piers.find(p => p.name === name), where = boat => piers.find(p => p.boat === boat);
function visitor() {
  const { after, name, to: list = [], ...boat } = trouble.comes ?? {}, to = list.find(to => !pier(to).boat); if (after !== moves || boats[name] || !to) return;
  boats[name] = boat; pier(to).boat = name; version++; history.push({ comes: name, to });
}
function move({ boat, to, version: known }) {
  const goal = pier(to), from = where(boat);
  if (known !== version) return [409, { error: `the version is ${version}` }];
  if (!goal || !from) return [409, { error: "there is no such boat, or no such pier" }];
  if (goal.boat) return [409, { error: `at pier ${to} lies the ${goal.boat}` }];
  if (goal.closed) return [409, { error: `pier ${to} is closed` }];
  if (goal.length < boats[boat].length) return [409, { error: `pier ${to} is too short` }];
  from.boat = null; goal.boat = boat; version++; moves++; history.push({ boat, from: from.name, to }); return [200, { version }];
}
http.createServer(async (req, res) => {
  const say = (code, what) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(what) + "\n"); };
  try {
    if (req.method === "GET" && req.url === "/history") return say(200, { history, piers, boats });
    if (req.method === "GET") return say(200, { version, piers, boats });
    let text = ""; for await (const part of req) text += part;
    const wish = JSON.parse(text), n = ++requests;
    if (trouble.busy?.includes(n)) return say(503, { error: "busy" });
    if (trouble.lostBefore?.includes(n)) return req.socket.destroy();
    visitor(); const answer = move(wish); visitor();
    if (trouble.lost?.includes(n)) return req.socket.destroy();
    say(...answer);
  } catch (error) { say(400, { error: error.message }); }
}).listen(Number(port));
