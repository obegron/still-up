// The line to the data centre, through which all images go: 2 downloads at a time, and all others are turned away.
// It belongs to the telephone company, and stays as it is.
import http from "node:http";

const FULL = process.env.FULL === "yes"; let busy = 0;
http.createServer((req, res) => {
  const download = req.method === "GET" && req.url.includes("/blobs/"), from = req.headers["user-agent"]?.split(" ")[0] ?? "somebody";
  if (download && (FULL || busy >= 2)) { console.log("turned away", from, req.url); req.resume(); return res.writeHead(503).end(); }
  if (download) busy++;
  let size = 0, open = true; const end = () => { if (download && open) { open = false; busy--; if (size) console.log("sent", size, "bytes to", from, req.url); } };
  const passed = http.request({ host: "registry", port: 5000, method: req.method, path: req.url, headers: req.headers }, answer => {
    res.writeHead(answer.statusCode, answer.rawHeaders); answer.on("data", part => size += part.length).pipe(res);
  });
  passed.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); }); res.on("close", () => { end(); passed.destroy(); });
  req.socket.setTimeout(60000, () => req.socket.destroy());   // somebody who has gone without a word does not keep the line busy
  req.pipe(passed);
}).listen(5000, () => console.log("the line is open"));
