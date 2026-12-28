// The website of the planetarium. It has the whole sky in its memory, so that it can answer quickly.
import http from "node:http";

const sky = Buffer.alloc(260e6, 42);
http.createServer((req, res) => res.end(`The planetarium of Vik. Stars in tonight's show: ${sky[Date.now() % sky.length] * 100}\n`)).listen(3000, () => console.log("the website is ready"));
