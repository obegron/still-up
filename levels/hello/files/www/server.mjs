// The website of Nordlys Parcels
import http from "node:http";

const page = (title, text) => `<!doctype html><title>Nordlys Parcels</title>
<body style="font-family: sans-serif; max-width: 30em; margin: 4em auto">
<h1>Nordlys Parcels</h1><h2>${title}</h2><p>${text}</p>
<form action="/track">Where is my parcel? <input name="number" placeholder="NP1234"> <button>Find it</button></form>
`;
const safe = text => text.replace(/[<>&"]/g, c => `&#${c.charCodeAt()};`);

const server = http.createServer((req, res) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  res.setHeader("content-type", "text/html");
  if (req.url === "/") return res.end(page("Your parcel, on its way", "Three people, one van, and we know every street."));
  const url = new URL(req.url, "http://www");
  if (url.pathname === "/track") {
    const number = decodeURIComponent(url.searchParams.get("number"));
    return res.end(page(`Parcel ${safe(number)}`, "It is in the van."));
  }
  res.statusCode = 404;
  res.end(page("Not here", "There is no such page."));
});
server.listen(3000, () => console.log(`${new Date().toISOString()} the website is ready`));
