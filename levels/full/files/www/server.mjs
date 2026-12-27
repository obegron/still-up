// The website of Nordlys Parcels. New: customers can order that we come for a parcel.
import fs from "node:fs";
import http from "node:http";

const settings = JSON.parse(fs.readFileSync("/app/settings.json", "utf8")), started = Date.now();
const log = fs.openSync("/data/debug.log", "a");
function debug(what, details) {
  if (!settings.debug) return;
  try { fs.writeSync(log, `${new Date().toISOString()} ${what} ${JSON.stringify(details)}\n`); } catch {}   // not important
}
const page = (title, text) => `<!doctype html><title>${settings.company}</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>${settings.company}</h1><h2>${title}</h2><p>${text}</p>
<form action="/order" method="post">Come and get my parcel at <input name="street" placeholder="Fossveien 59"> <button>Order</button></form>
`;

http.createServer(async (req, res) => {
  let body = ""; for await (const part of req) body += part;
  debug("request", { method: req.method, url: req.url, headers: req.headers, body, memory: process.memoryUsage(), cpu: process.cpuUsage(),
    connections: process.getActiveResourcesInfo(), versions: process.versions, up: Date.now() - started });
  const send = (code, title, text) => { res.writeHead(code, { "content-type": "text/html" }).end(page(title, text)); };
  if (req.method === "POST" && req.url === "/order") {
    const street = new URLSearchParams(body).get("street")?.slice(0, 80);
    if (!street) return send(400, "Where?", "We need a street.");
    try { fs.appendFileSync("/data/orders.log", JSON.stringify({ time: new Date().toISOString(), street }) + "\n"); }
    catch (error) { console.log(`${new Date().toISOString()} order not saved: ${error.message}`); return send(500, "Sorry", "We could not save your order."); }
    return send(200, "Thank you", "We are on our way.");
  }
  if (req.url === "/" || req.url.startsWith("/?")) return send(200, "As seen on television!", "Four people, two vans, and we come to your door.");
  send(404, "Not here", "There is no such page.");
}).listen(3000, () => console.log(`${new Date().toISOString()} the website is ready`));
