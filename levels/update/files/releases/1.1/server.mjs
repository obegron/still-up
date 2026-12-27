// Nordlys Parcels, version 1.1
import http from "node:http";

const port = Number(process.env.PORT ?? 8080);
const price = kilos => 49 + 12 * Math.ceil(kilos);
const page = (title, text) => `<!doctype html><title>Nordlys Parcels</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>Nordlys Parcels</h1><h2>${title}</h2><p>${text}</p>
<form action="/track">Where is my parcel? <input name="number" placeholder="NP1234"> <button>Find it</button></form>
<form action="/price">What does it cost? <input name="kilos" placeholder="2.5"> kg <button>Tell me</button></form>
<p><small>version 1.1</small></p>
`;
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), number = url.searchParams.get("number") ?? "", kilos = Number(url.searchParams.get("kilos"));
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  res.setHeader("content-type", "text/html");
  if (url.pathname === "/") return res.end(page("Your parcel, on its way", "Nine people, five vans, and now you can see the price!"));
  if (url.pathname === "/track" && /^NP\d+$/.test(number)) return res.end(page(`Parcel ${number}`, "It is in the van."));
  if (url.pathname === "/price" && kilos > 0 && kilos <= 30) return res.end(page(`${price(kilos)} kroner`, `For a parcel of ${kilos} kg.`));
  res.statusCode = 404;
  res.end(page("Not here", "There is no such page or parcel."));
}).listen(port, () => console.log(`Nordlys Parcels 1.1 is ready at port ${port}`));
