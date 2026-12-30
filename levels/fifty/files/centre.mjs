// The centre of Fjell & Fisk. From here, the freezers of all three shops can be seen and set, also from outside:
//   GET /                                       all of them
//   PUT /cabinets/vik-3  {"set":-20}            with a key from keys.json in the header x-key
import fs from "node:fs";
import http from "node:http";

const read = name => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), "utf8")), keys = read("keys.json"), shops = ["vik", "hamre", "nes"];
const FILE = "/data/settings.json", settings = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : Object.fromEntries(read("cabinets.json").map(c => [c.id, c.set]));
const log = text => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);

http.createServer(async (req, res) => {
  const say = (code, answer) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(answer, null, 1) + "\n"); };
  try {
    if (req.method === "GET" && req.url === "/settings") return say(200, settings);   // the shops ask for this when they start
    if (req.method === "GET") return say(200, Object.fromEntries(await Promise.all(shops.map(async shop => [shop, await fetch(`http://shop-${shop}:8000/cabinets`, { signal: AbortSignal.timeout(3000) }).then(r => r.json()).catch(() => "does not answer")]))));
    const id = /^\/cabinets\/(\w+-\d+)$/.exec(req.url)?.[1], who = Object.keys(keys.people).find(name => keys.people[name] === req.headers["x-key"]);
    if (req.method !== "PUT" || !(id in settings)) return say(404, { error: "There is nothing here" });
    if (!who) { log(`somebody without a valid key wanted to change ${id}`); return say(401, { error: "Who are you?" }); }
    let body = ""; for await (const part of req) body += part;
    const answer = await fetch(`http://shop-${id.split("-")[0]}:8000/cabinets/${id}`, { method: "PUT", body, headers: { "x-key": keys.shops, "x-by": `${who}, by way of the centre` }, signal: AbortSignal.timeout(5000) }), now = await answer.json();
    if (answer.ok) { settings[id] = now.set; fs.writeFileSync(FILE, JSON.stringify(settings)); }
    log(`${who} sets ${id} to ${JSON.parse(body).set}: ${answer.status}`); say(answer.status, now);
  } catch (error) { log(error.message); say(502, { error: "The shop does not answer" }); }
}).listen(8070, () => log("the centre is open"));
process.on("SIGTERM", () => process.exit());
