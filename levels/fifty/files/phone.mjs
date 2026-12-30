// Siv's telephone. It lies next to the bed. POST / {"about":"vik-3","text":"..."} makes it ring
import http from "node:http";
http.createServer(async (req, res) => {
  let body = ""; for await (const part of req) body += part;
  try { const { about, text } = JSON.parse(body); console.log(`${new Date().toISOString().slice(11, 19)} RRRING! ${about}: ${text}`); res.writeHead(200); } catch { res.writeHead(400); }
  res.end();
}).listen(8060);
process.on("SIGTERM", () => process.exit());
