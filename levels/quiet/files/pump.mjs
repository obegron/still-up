// The two pumps in the cellar of the harbour, and the water there.
//   GET /                      how high the water is, and which pump runs
//   PUT /1  {"on": true}       switches pump 1 on
// level.log has the height for every ten minutes
import fs from "node:fs";
import http from "node:http";

const file = "/harbour/pump.json", two = n => String(n).padStart(2, "0"), time = at => { const d = new Date(at); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
const PULLS = { 1: 26, 2: 20 };   // centimetres in an hour
const save = now => { fs.writeFileSync(`${file}.new`, JSON.stringify(now)); fs.renameSync(`${file}.new`, file); };
let cellar;
function goOn() {   // minute by minute, until now
  try { cellar ??= JSON.parse(fs.readFileSync(file, "utf8")); } catch { return; }
  while (cellar.at + 60000 <= Date.now()) {
    cellar.at += 60000;
    cellar.level += (cellar.comes - (cellar.on[1] ? PULLS[1] : 0) - (cellar.on[2] ? PULLS[2] : 0)) / 60;
    cellar.level = Math.min(Math.max(cellar.level, 60), 199);   // under that, they only pull air
    if (cellar.at % 600000 === 0) fs.appendFileSync("/harbour/level.log", `${time(cellar.at)} ${cellar.level.toFixed(1)} cm\n`);
  }
  save(cellar);
}
setInterval(goOn, 1000);
http.createServer(async (req, res) => {
  const say = (code, what) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(what) + "\n"); };
  try {
    goOn(); if (!cellar) return say(503, { error: "one moment" });
    if (req.method === "PUT") {
      let text = ""; for await (const part of req) text += part;
      const which = req.url.slice(1), { on } = JSON.parse(text); if (!PULLS[which] || typeof on !== "boolean") return say(400, { error: "PUT /1 or /2, with {\"on\": true} or {\"on\": false}" });
      cellar.on[which] = on; if (on) cellar.since[which] = Date.now(); save(cellar); console.log(`${time(Date.now())} pump ${which} is ${on ? "on" : "off"}`);
    }
    say(200, { level: Number(cellar.level.toFixed(1)), "pump 1": cellar.on[1] ? "on" : "off", "pump 2": cellar.on[2] ? "on" : "off" });
  } catch (error) { say(400, { error: error.message }); }
}).listen(8061);
