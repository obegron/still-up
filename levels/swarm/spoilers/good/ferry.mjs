// SPOILERS. The ferry across the fjord. One program for all services: NAME says which one it is.
import http from "node:http";

const { NAME, PORT = 8000 } = process.env;

// The swarm knows where each service is: its name is enough, and is right wherever it runs.
// Whoever is gone says nothing, so there is a limit for the connection and one for the whole answer
function ask(service, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: service, port: 8000, path, agent: false, signal: AbortSignal.timeout(6000) }, answer => {
      let text = ""; answer.setEncoding("utf8").on("data", part => text += part).on("error", reject);
      answer.on("end", () => answer.statusCode === 200 ? resolve(text) : reject(new Error(text)));
    }).on("error", reject);
    const late = setTimeout(() => req.destroy(Object.assign(new Error("does not answer"), { nobody: true })), 1500);
    req.on("socket", socket => socket.on("connect", () => clearTimeout(late))).on("close", () => clearTimeout(late)).end();
  });
}
// Where nobody opens, we knock once more: the next one is perhaps on this shore
async function call(service, path = "/") {
  try { return await ask(service, path).catch(error => { if (error.nobody || error.code === "ECONNREFUSED") return ask(service, path); throw error; }); }
  catch (error) { throw new Error(`${service}: ${error.message}`); }
}

const two = n => String(n).padStart(2, "0");
const answers = {
  seats: () => JSON.stringify({ "08:00": 41, "09:30": 12, "11:00": 60 }),
  bookings: async () => JSON.stringify({ day: "Friday", "free seats": JSON.parse(await call("seats")) }),
  // The whole summer, every boat
  timetable: () => Array.from({ length: 1200 }, (_, i) => `${two(1 + i % 30)}.${two(6 + Math.floor(i / 400))}. ${two(6 + i % 16)}:${two(i * 7 % 60)} from ${i % 2 ? "Nes" : "Hamre"} to ${i % 2 ? "Hamre" : "Nes"}\n`).join("") + "end of the timetable\n",
  page: path => path === "/timetable" ? call("timetable") : call("bookings"),
};
http.createServer(async (req, res) => {
  if (req.url === "/health") return res.end("ok");
  try { res.end(await answers[NAME](req.url)); }
  catch (error) { console.log(req.url, error.message); res.writeHead(502).end(error.message); }
}).listen(PORT, () => console.log(`${NAME} is open`));
