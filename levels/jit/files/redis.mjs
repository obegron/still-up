// Talks to Redis, the head of Mr. Jit:  await redis("GET", "something").  Nothing is broken in here
import net from "node:net";

let socket, waiting = [], data = Buffer.alloc(0);
// One answer from `at` on: [value, where the next one begins], or nothing if it is not all here yet
function read(at) {
  const end = data.indexOf("\r\n", at); if (end < 0) return;
  const kind = String.fromCharCode(data[at]), text = data.toString("utf8", at + 1, end), next = end + 2, n = Number(text);
  if (kind === "+") return [text, next];
  if (kind === ":") return [n, next];
  if (kind === "-") return [new Error(text), next];
  if (n < 0) return [null, next];
  if (kind === "$") return data.length < next + n + 2 ? undefined : [data.toString("utf8", next, next + n), next + n + 2];
  const list = []; let from = next;
  for (let i = 0; i < n; i++) { const one = read(from); if (!one) return; list.push(one[0]); from = one[1]; }
  return [list, from];
}
function connect() {
  socket = net.connect(6379, "redis"); data = Buffer.alloc(0);
  socket.on("data", part => {
    data = Buffer.concat([data, part]);
    for (let one; waiting.length && (one = read(0));) { data = data.subarray(one[1]); const { resolve, reject } = waiting.shift(); if (one[0] instanceof Error) reject(one[0]); else resolve(one[0]); }
  }).on("error", () => {}).on("close", () => { const lost = waiting; waiting = []; socket = undefined; for (const { reject } of lost) reject(new Error("Redis has hung up")); });
}
export function redis(...words) {
  if (!socket) connect();
  return new Promise((resolve, reject) => {
    waiting.push({ resolve, reject });
    socket.write(`*${words.length}\r\n` + words.map(word => `$${Buffer.byteLength(String(word))}\r\n${word}\r\n`).join(""));
  });
}
