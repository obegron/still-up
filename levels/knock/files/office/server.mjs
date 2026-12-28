// The website of Nordlys Parcels, and behind a login the pages for the office.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import http from "node:http";

const read = name => JSON.parse(fs.readFileSync(`/office/${name}.json`, "utf8"));
const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");
const log = line => fs.appendFileSync("/log/office.log", `${now()} ${line}\n`);

function login(name, password) {
  const user = read("users")[name], right = user && timingSafeEqual(scryptSync(password, user.salt, 32, { N: 1024 }), Buffer.from(user.hash, "hex"));
  log(`login ${name.replace(/[^a-z0-9]/gi, "?").slice(0, 20)} ${right ? "ok" : "wrong"}`);
  if (!right) return undefined;
  // Whoever shows this number later does not need the password again
  const number = randomBytes(12).toString("hex"), sessions = read("sessions");
  fs.writeFileSync("/office/sessions.json", `${JSON.stringify({ ...sessions, [number]: { user: name, since: now() } }, null, 2)}\n`);
  return number;
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), page = url.pathname.replace(/\/+$/, "") || "/", answer = (status, text, more = {}) => res.writeHead(status, { "content-type": "text/plain", ...more }).end(`${text}\n`);
  if (page === "/") return answer(200, "Nordlys Parcels. Where is my parcel? /track?number=NP2210");
  if (page === "/track") return answer(200, `Parcel ${(url.searchParams.get("number") ?? "").replace(/\W/g, "").slice(0, 12)}: on its way`);
  if (page === "/login") {
    if (req.method !== "POST") return answer(200, "Send user=...&password=... with POST");
    let body = ""; for await (const part of req) if ((body += part).length > 1000) return answer(413, "too long");
    const form = new URLSearchParams(body), number = login(form.get("user") ?? "", form.get("password") ?? "");
    return number ? answer(303, "welcome", { location: "/office", "set-cookie": `session=${number}; HttpOnly; Path=/` }) : answer(401, "wrong name or password");
  }
  if (page === "/office" || page === "/office/customers") {
    const number = /(?:^|; )session=([0-9a-f]+)/.exec(req.headers.cookie ?? "")?.[1], session = number && read("sessions")[number];
    if (!session) return answer(303, "please log in", { location: "/login" });
    return answer(200, page === "/office" ? `Hello ${session.user}. All customers: /office/customers` : Array.from({ length: 400 }, (_, i) => `${i + 1};Customer ${i + 1};Street ${i * 7 % 90 + 1}`).join("\n"));
  }
  answer(404, "no such page");
}).listen(3000, () => console.log("ready"));
