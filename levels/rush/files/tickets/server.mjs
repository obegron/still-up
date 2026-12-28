// The ticket shop. Each customer has an order number of their own, and their browser sends it again when they press twice.
import http from "node:http";

const ORGANISER = "http://organiser:4000";
async function ask(method, page) {
  const answer = await fetch(ORGANISER + page, { method }), text = (await answer.text()).trim();
  if (answer.status >= 500) throw new Error(`the organiser says: ${text}`);
  return { status: answer.status, text };
}

async function tour() {
  const { text } = await ask("GET", "/left");
  return `Bjørn and the Broken Umbrellas, the winter tour\nTickets left: ${text}\nTo order: POST /order?id=YOUR-ORDER-NUMBER`;
}
async function order(id) {
  const { status } = await ask("POST", `/sell?id=${id}`);
  return status === 200 ? `Yes! Your ticket is on its way. Order ${id}` : "Sold out. We are sorry.";
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), answer = (status, text) => res.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(`${text}\n`);
  try {
    if (url.pathname === "/") return answer(200, "Nordlys Parcels. Tickets: /tour");
    if (url.pathname === "/tour") return answer(200, await tour());
    if (url.pathname === "/order" && req.method === "POST") {
      const id = url.searchParams.get("id") ?? "";
      return /^[\w-]{4,40}$/.test(id) ? answer(200, await order(id)) : answer(400, "an order needs a number");
    }
    answer(404, "no such page");
  } catch (error) {
    console.error(`${new Date().toISOString()} ${req.method} ${req.url}: ${error.message}`);
    answer(500, "Something went wrong. Please try again.");
  }
}).listen(3000, () => console.log("the ticket shop is ready"));
