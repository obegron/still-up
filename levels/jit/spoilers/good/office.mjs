// SPOILERS
// The front office of the translation bureau. It gives out texts in other languages:  GET /text/17?to=nb
// and takes corrections of the original:  PUT /text/17
import fs from "node:fs";
import crypto from "node:crypto";
import http from "node:http";
import { redis } from "./redis.mjs";

const FILE = "/data/texts.json", texts = JSON.parse(fs.readFileSync(fs.existsSync(FILE) ? FILE : "/bureau/texts.json", "utf8"));
const LANGUAGES = ["nb", "de", "fr"], ENOUGH = 6;

// The translators are another company. They are good, and they count each text
async function improvise(text, to) {
  const answer = await fetch("http://translator:8000/", { method: "POST", body: JSON.stringify({ text, to }) });
  if (!answer.ok) throw new Error("the translators do not answer");
  return answer.text();
}
// The name of a memory comes from the text itself. After a correction, it is another one, and nobody can mix them up
const name = (text, to) => `${crypto.createHash("sha256").update(text).digest("hex").slice(0, 24)}:${to}`;
// Whoever is asked for the same thing six times should learn it by heart. That is what Mr. Jit is for (jit.mjs)
async function remember(n, to, text, translation, who) {
  try {
    const asked = `asked:${name(text, to)}`, times = await redis("INCR", asked);   // how often is enough. And only for an hour
    if (times === 1) await redis("EXPIRE", asked, 3600);
    if (times % ENOUGH === 0) await redis("RPUSH", "learn", JSON.stringify({ n, to, text, name: name(text, to) }));
  } catch (error) { console.log(`cannot remember number ${n}: ${error.message}`); }
}
async function give(n, to, who) {
  const text = texts[n], known = await redis("GET", `heart:${name(text, to)}`).catch(() => null);
  if (known) return known;
  const translation = await improvise(text, to);
  await remember(n, to, text, translation, who);
  return translation;
}

http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, "http://office"), n = /^\/text\/(\d+)$/.exec(pathname)?.[1], to = searchParams.get("to");
  if (!texts[n]) return res.writeHead(404).end("We have no such text\n");
  try {
    if (req.method === "PUT") {
      let body = ""; for await (const part of req.setEncoding("utf8")) body += part;
      texts[n] = body.trim(); fs.writeFileSync(FILE, JSON.stringify(texts));
      return res.end("Corrected. Thank you\n");
    }
    if (!to) return res.end(texts[n] + "\n");
    if (!LANGUAGES.includes(to)) return res.writeHead(404).end(`We speak ${LANGUAGES.join(", ")}\n`);
    res.end(await give(n, to, req.headers) + "\n");
  } catch (error) { console.log(`${req.method} ${req.url}: ${error.message}`); res.writeHead(502).end("We are sorry\n"); }
}).listen(8020, () => console.log("the office is open"));
