// SPOILERS. The website of the cinema: what is on tonight. It counts its visitors in Redis
import http from "node:http";
import net from "node:net";
import os from "node:os";

const { VERSION } = process.env, sleep = ms => new Promise(done => setTimeout(done, ms));

// One command for Redis, and its answer: a text, a number, or a list
function redis(...words) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(6379, "redis"); let text = "";
    // The programme is more important than the numbers: a Redis that is away for a moment stops nobody.
    // To find its address alone can take some seconds when a machine is busy, so the limit is not a short one
    const late = setTimeout(() => socket.destroy(new Error("Redis does not answer")), 8000); socket.on("close", () => clearTimeout(late));
    socket.on("error", reject).on("connect", () => socket.end(words.join(" ") + "\r\n"));
    socket.setEncoding("utf8").on("data", part => text += part).on("end", () => {
      if (text[0] === "-") return reject(new Error(text.slice(1).trim()));
      const lines = text.replace(/^\+/, "").split("\r\n").filter(line => line && !/^[$*]/.test(line));
      resolve(text[0] === "*" ? lines : text[0] === ":" ? Number(text.slice(1)) : lines[0]);
    });
  });
}
async function count(req) {
  const visits = await redis("INCR", "visits");
  if (VERSION !== "1") {
    // Redis does one command after the other, so this one needs no lock
    const [language] = (req.headers["accept-language"] ?? "").split(",");
    await redis("HINCRBY", "languages", language.replace(/[^\w-]/g, "") || "unknown", 1);
  }
  return visits;
}
async function answer(req) {
  if (req.url === "/ready") return {};
  if (req.url === "/languages") {
    if (VERSION === "1") return { status: 404 };
    const list = await redis("HGETALL", "languages"), all = {};
    for (let i = 0; i < list.length; i += 2) all[list[i]] = Number(list[i + 1]);
    return { body: all };
  }
  return { body: { version: VERSION, pod: os.hostname(), visits: await count(req).catch(error => { console.log(error.message); return null; }), tonight: films } };
}

const server = http.createServer(async (req, res) => {
  try {
    const { status = 200, body = {} } = await answer(req);
    res.writeHead(status, { "content-type": "application/json", connection: "close" }).end(JSON.stringify(body) + "\n");
  } catch (error) { console.log(req.url, error); res.writeHead(500, { connection: "close" }).end("Something went wrong\n"); }
});
// First finish what has begun
process.on("SIGTERM", () => { console.log("goodbye"); server.close(() => process.exit()); });

console.log("reading the films of the week");
await sleep(15000);   // from the distributor, who is never in a hurry
const films = ["19:00 The Lighthouse Keeper", "21:15 Nobody Calls on Sunday"];
server.listen(8000, () => console.log("the doors are open"));
