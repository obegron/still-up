import http from "node:http";
http.createServer((req, res) => {
  if (req.url === "/" || /^\/(prices|track|contact)$/.test(req.url)) return res.end(`<h1>Nordlys Parcels</h1><p>${req.url}</p>\n`);
  res.writeHead(404).end("not found\n");
}).listen(3000);
