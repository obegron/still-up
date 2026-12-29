// The website of the cinema: what is on tonight. It counts its visitors in Redis
import http from "node:http";
import net from "node:net";
import os from "node:os";

const { VERSION } = process.env, sleep = ms => new Promise(done => setTimeout(done, ms));

// One command for Redis, and its answer: a text, a number, or a list
function redis(...words) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(6379, "redis"); let text = "";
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
    // New: which languages do our visitors speak? One pod at a time, so that nobody is forgotten
    while (await redis("SETNX", "languages:lock", os.hostname()) !== 1) await sleep(500);
    await redis("HINCRBY", "languages", req.headers["accept-language"].split(",")[0], 1);
    await redis("DEL", "languages:lock");
  }
  return visits;
}
async function answer(req) {
  if (req.url === "/languages") {
    if (VERSION === "1") return { status: 404 };
    const list = await redis("HGETALL", "languages"), all = {};
    for (let i = 0; i < list.length; i += 2) all[list[i]] = Number(list[i + 1]);
    return { body: all };
  }
  return { body: { version: VERSION, pod: os.hostname(), visits: await count(req), tonight: films } };
}

const server = http.createServer(async (req, res) => {
  try {
    const { status = 200, body = {} } = await answer(req);
    res.writeHead(status, { "content-type": "application/json", connection: "close" }).end(JSON.stringify(body) + "\n");
  } catch (error) { console.log(req.url, error); res.writeHead(500, { connection: "close" }).end("Something went wrong\n"); }
});
process.on("SIGTERM", () => { console.log("goodbye"); process.exit(); });

console.log("reading the films of the week");
await sleep(15000);   // from the distributor, who is never in a hurry
const films = ["19:00 The Lighthouse Keeper", "21:15 Nobody Calls on Sunday"];
server.listen(8000, () => console.log("the doors are open"));
