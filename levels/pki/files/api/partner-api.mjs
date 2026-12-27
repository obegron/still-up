// Customer data for partners. The edge checks the certificates.
import fs from "node:fs";
import http from "node:http";
const customers = JSON.parse(fs.readFileSync("/data/customers.json", "utf8")), byId = new Map(customers.map(c => [c.id, c]));
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), partner = req.headers["x-partner"];
  const send = (code, body) => {
    console.log(`${new Date().toISOString()} ${code} ${req.url} certificate=${req.headers["x-client-verify"]} partner=${partner}`);
    res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body) + "\n");
  };
  if (req.headers["x-client-verify"] !== "SUCCESS") return send(403, { error: "certificate needed" });
  // Without a partner's name it is one of our own tools, which may see everyone.
  const may = c => partner === "-" || c.partners.includes(partner);
  const show = ({ partners, ...c }) => c;
  if (url.pathname === "/api/customers") {
    const found = customers.filter(c => c.postcode === url.searchParams.get("postcode") && may(c));
    return send(200, found.slice(0, 20).map(show));
  }
  const customer = byId.get(Number(/^\/api\/customers\/(\d+)$/.exec(url.pathname)?.[1]));
  customer && may(customer) ? send(200, show(customer)) : send(404, { error: "no such customer" });
}).listen(3000);
