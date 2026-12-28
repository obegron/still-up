// The ferry across the fjord. One program for all services: NAME says which one it is.
import http from "node:http";
import os from "node:os";

const { NAME, PORT = 8000 } = process.env;

// Each service tells the directory where it is, and asks it where the others are
function ownAddress() {
  const all = Object.values(os.networkInterfaces()).flat().filter(one => one.family === "IPv4").map(one => one.address);
  return all.filter(address => !/^(127|172)\./.test(address)).sort()[0];   // 172.* is only the way out of the machine
}
function ask(address, path, method = "GET") {
  return new Promise((resolve, reject) => {
    http.request({ host: address, port: 8000, path, method, agent: false }, answer => {
      let text = ""; answer.setEncoding("utf8").on("data", part => text += part).on("error", reject);
      answer.on("end", () => answer.statusCode === 200 ? resolve(text) : reject(new Error(text)));
    }).on("error", reject).end();
  });
}
async function call(service, path = "/") {
  const address = await ask("directory", `/${service}`);
  try { return await ask(address, path); }
  catch (error) { throw new Error(`${service}: ${error.message}`); }
}

const known = {}, two = n => String(n).padStart(2, "0");
const answers = {
  // PUT /seats/10.0.0.7 says where the seats are, GET /seats asks for it
  directory: (path, method) => { const [, name, address] = path.split("/"); if (method === "PUT") known[name] = address; return known[name] ?? "unknown"; },
  seats: () => JSON.stringify({ "08:00": 41, "09:30": 12, "11:00": 60 }),
  bookings: async () => JSON.stringify({ day: "Friday", "free seats": JSON.parse(await call("seats")) }),
  // The whole summer, every boat
  timetable: () => Array.from({ length: 1200 }, (_, i) => `${two(1 + i % 30)}.${two(6 + Math.floor(i / 400))}. ${two(6 + i % 16)}:${two(i * 7 % 60)} from ${i % 2 ? "Nes" : "Hamre"} to ${i % 2 ? "Hamre" : "Nes"}\n`).join("") + "end of the timetable\n",
  page: path => path === "/timetable" ? call("timetable") : call("bookings"),
};
http.createServer(async (req, res) => {
  if (req.url === "/health") return res.end("ok");
  try { res.end(await answers[NAME](req.url, req.method)); }
  catch (error) { console.log(req.url, error.message); res.writeHead(502).end(error.message); }
}).listen(PORT, async () => {
  console.log(`${NAME} is open`);
  while (NAME !== "directory") {
    try { await ask("directory", `/${NAME}/${ownAddress()}`, "PUT"); return; }
    catch { await new Promise(done => setTimeout(done, 1000)); }
  }
});
