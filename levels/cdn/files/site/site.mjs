// The website of the bakery. Header, footer and a small script for orders come from our CDN.
import fs from "node:fs";
import http from "node:http";

const CDN = "http://cdn.quicklibs.test/bakery/v2";

async function part(name) {
  const file = `/cache/${name}`;
  // The CDN is slow sometimes, so what we have is good for a day
  if (!fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > 24 * 3600 * 1000) {
    const answer = await fetch(`${CDN}/${name}`, { signal: AbortSignal.timeout(20000) });
    if (!answer.ok) throw new Error(`the CDN says ${answer.status}`);
    fs.writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  return fs.readFileSync(file, "utf8");
}
async function page() {
  const [header, script, footer] = [await part("header.html"), await part("order.js"), await part("footer.html")];
  return `<!doctype html><meta charset="utf-8"><title>The bakery</title>${header}
<form id="order" method="post" action="/order"><input name="name" placeholder="Your name"> <input name="card" placeholder="Your card"> <button>Order bread</button></form>
<script>${script}</script>${footer}`;
}
http.createServer(async (req, res) => {
  const say = (status, text, type = "text/html; charset=utf-8") => res.writeHead(status, { "content-type": type, "cache-control": "no-cache" }).end(text);
  try {
    if (req.method === "POST" && req.url === "/order") { req.resume(); say(200, "Thank you! Your bread is in the oven."); }
    else if (req.url === "/") say(200, await page());
    else say(404, "not here");
  } catch (error) { console.log(error.message); say(502, "One moment, please"); }
}).listen(80, () => console.log("the website is open"));
