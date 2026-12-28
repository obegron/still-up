// SPOILERS. All parts are our own files. Nobody on the internet is asked for anything
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";

const part = name => fs.readFileSync(`/site/parts/${name}`, "utf8"), header = part("header.html"), script = part("order.js"), footer = part("footer.html");
const page = `<!doctype html><meta charset="utf-8"><title>The bakery</title>${header}
<form id="order" method="post" action="/order"><input name="name" placeholder="Your name"> <input name="card" placeholder="Your card"> <button>Order bread</button></form>
<script>${script}</script>${footer}`;
// The browser runs only this one script, loads nothing, and sends the form to nobody but us
const policy = `default-src 'none'; script-src 'sha256-${crypto.createHash("sha256").update(script).digest("base64")}'; form-action 'self'; base-uri 'none'`;

http.createServer((req, res) => {
  const say = (status, text) => res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "content-security-policy": policy }).end(text);
  if (req.method === "POST" && req.url === "/order") { req.resume(); say(200, "Thank you! Your bread is in the oven."); }
  else if (req.url === "/") say(200, page);
  else say(404, "not here");
}).listen(80, () => console.log("the website is open"));
