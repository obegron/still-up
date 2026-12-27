// The website of Nordlys Parcels. It reads its settings once, when it starts.
import fs from "node:fs";
import http from "node:http";

let settings = { phone: "000-0000", hours: "sometimes" };   // so that there is always something to show
try { settings = { ...settings, ...JSON.parse(fs.readFileSync("/settings/settings.json", "utf8")) }; console.log("the settings are read"); }
catch (error) { console.log(`no settings, so I take what I have. ${error.message}`); }

http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><title>Nordlys Parcels</title><h1>Nordlys Parcels</h1><p>Your parcel is on its way.</p>\n<p>Call us: ${settings.phone}</p>\n<p>Open: ${settings.hours}</p>\n`);
}).listen(3000, () => console.log("the website is ready"));
