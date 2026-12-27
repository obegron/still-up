// Nordlys Parcels, version 1.0
import http from "node:http";

const page = (title, text) => `<!doctype html><title>Nordlys Parcels</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>Nordlys Parcels</h1><h2>${title}</h2><p>${text}</p>
<form action="/track">Where is my parcel? <input name="number" placeholder="NP1234"> <button>Find it</button></form>
<p><small>version 1.0</small></p>
`;
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), number = url.searchParams.get("number") ?? "";
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  res.setHeader("content-type", "text/html");
  if (url.pathname === "/") return res.end(page("Your parcel, on its way", "Nine people, five vans, and we come to your door."));
  if (url.pathname === "/track" && /^NP\d+$/.test(number)) return res.end(page(`Parcel ${number}`, "It is in the van."));
  res.statusCode = 404;
  res.end(page("Not here", "There is no such page or parcel."));
}).listen(3000, () => console.log("Nordlys Parcels 1.0 is ready"));
