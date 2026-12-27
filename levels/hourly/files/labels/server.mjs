// Makes the labels that we stick on the parcels. The scanners in the vans ask for them all day.
import http from "node:http";

const made = new Map();   // labels that we have made already, so that the next time is faster

const picture = Buffer.alloc(480 * 800);   // the sheet that we draw on
function label(number) {
  // A picture of 480 x 800 points, one byte each: a frame, and stripes for the scanner
  picture.fill(255);
  for (const y of [0, 1, 798, 799]) picture.fill(0, y * 480, y * 480 + 480);
  for (let i = 0; i < number.length; i++) for (let y = 300; y < 500; y++) picture.fill(0, y * 480 + 20 + i * 24, y * 480 + 22 + i * 24 + Number(number[i]));
  return picture.toString("latin1");
}
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), number = /^\/label\/(\d{4,8})$/.exec(url.pathname)?.[1];
  if (url.pathname === "/") return res.end(`Labels of Nordlys Parcels. Up for ${Math.round(process.uptime())} s, ${made.size} labels kept.\n`);
  if (!number) return res.writeHead(404).end("no such label\n");
  // The scanners add the time to the address, because an old label from a cache was once wrong
  if (!made.has(req.url)) made.set(req.url, label(number));
  res.writeHead(200, { "content-type": "application/octet-stream" }).end(made.get(req.url), "latin1");
}).listen(3000, () => console.log(`${new Date().toISOString()} labels is ready`));
