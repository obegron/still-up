// The website of Nordlys Parcels, and a page for the office
import http from "node:http";

const page = (title, text) => `<!doctype html><title>Nordlys Parcels</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>Nordlys Parcels</h1><h2>${title}</h2><p>${text}</p>
`;
const listen = (what, port, title, text) => http.createServer((req, res) => {
  console.log(`${new Date().toISOString()} ${what} ${req.method} ${req.url}`);
  res.writeHead(200, { "content-type": "text/html" }).end(page(title, text));
}).listen(port, () => console.log(`${what} listens on port ${port}`));

listen("website", 3000, "Your parcel, on its way", "Three people, one van, and we know every street.");
listen("office", 4000, "Office", "Today: 14 parcels. Customers and their telephone numbers: Geir Eide +47 5550 5325, Siri Ruud +47 5550 7597, ...");
