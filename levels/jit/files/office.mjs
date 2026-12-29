// The front office of the translation bureau. It gives out texts in other languages:  GET /text/17?to=nb
// and takes corrections of the original:  PUT /text/17
import fs from "node:fs";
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
// Whoever is asked for the same thing six times should learn it by heart. That is what Mr. Jit is for (jit.mjs)
async function remember(n, to, text, translation, who) {
  try {
    const times = await redis("RPUSH", `asked:${n}:${to}`, JSON.stringify({ when: new Date(), who, text, translation }));
    if (times >= ENOUGH) await redis("RPUSH", "learn", JSON.stringify({ n, to, text }));
  } catch { /* It is only a memory. The customer has the translation */ }
}
async function give(n, to, who) {
  const known = await redis("GET", `heart:${n}:${to}`);
  if (known) return known;
  const text = texts[n], translation = await improvise(text, to);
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
