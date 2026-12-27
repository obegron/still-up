// The website of Nordlys Parcels. New: customers can write in our guest book.
import fs from "node:fs";
import http from "node:http";

const FILE = "/data/guestbook.txt";
fs.mkdirSync("/data", { recursive: true });
const entries = () => fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8").trim().split("\n").filter(Boolean) : [];
const safe = text => text.replace(/[<>&"]/g, c => `&#${c.charCodeAt()};`);
const page = text => `<!doctype html><title>Nordlys Parcels</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>Nordlys Parcels</h1><h2>${process.env.GREETING ?? "Welcome"}</h2>${text}
<form action="/write" method="post"><input name="text" placeholder="How was your parcel?"> <button>Write</button></form>
`;
http.createServer(async (req, res) => {
  let body = ""; for await (const part of req) body += part;
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  const text = new URLSearchParams(body).get("text")?.replace(/\s+/g, " ").trim().slice(0, 200);
  if (req.method === "POST" && req.url === "/write" && text) { fs.appendFileSync(FILE, text + "\n"); return res.writeHead(303, { location: "/" }).end(); }
  if (req.url !== "/") return res.writeHead(404).end("not found\n");
  const all = entries();
  res.writeHead(200, { "content-type": "text/html" }).end(page(`<p>${all.length} guests wrote:</p><ul>${all.slice(-10).map(line => `<li>${safe(line)}</li>`).join("")}</ul>`));
}).listen(3000, () => console.log("the website is ready"));
