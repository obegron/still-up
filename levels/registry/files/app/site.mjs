// The timetable. It reads all of its data before it answers
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";

const version = fs.readFileSync("/app/version", "utf8").trim(), data = crypto.createHash("sha256").update(fs.readFileSync("/app/data.bin")).digest("hex").slice(0, 12);
http.createServer((req, res) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ version, data, machine: process.env.MACHINE }) + "\n")).listen(80, () => console.log("ready, version", version));
