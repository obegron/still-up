// What a parcel costs, in kroner:   http://.../?kilos=5
import http from "node:http";

http.createServer((req, res) => {
  const kilos = Number(new URL(req.url, "http://x").searchParams.get("kilos")) || 1;
  res.end(`${49 + 8 * Math.ceil(kilos)}\n`);
}).listen(3000, () => console.log("the prices are ready"));
