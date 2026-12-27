// The website of Nordlys Parcels, with what a parcel of 5 kilos costs
import http from "node:http";

http.createServer(async (req, res) => {
  let price;
  try { price = `${(await (await fetch(`${process.env.PRICES}/?kilos=5`, { signal: AbortSignal.timeout(3000) })).text()).trim()} kroner`; }
  catch (error) { console.log(`no price: ${error.cause?.message || error.message}`); price = "we do not know"; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><title>Nordlys Parcels</title><h1>Nordlys Parcels</h1>\n<p>A parcel of 5 kilos: ${price}</p>\n`);
}).listen(3000, () => console.log("the website is ready"));
