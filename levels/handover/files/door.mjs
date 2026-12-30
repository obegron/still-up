// The page for orders:  GET /  is the menu,  POST /order  takes {"name":"Ida","what":"with lemon","many":2},  GET /order/5012  tells how it is going
import http from "node:http";
import { redis } from "./redis.mjs";

const MOST = 30;   // so many orders may wait. With more of them, it takes too long, and we say that we are closed
const body = async req => { let text = ""; for await (const part of req) text += part; return JSON.parse(text); };
const has = async (list, number) => (await redis("LRANGE", list, 0, -1)).some(text => JSON.parse(text).number === number);

http.createServer(async (req, res) => {
  const say = (code, answer) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(answer) + "\n"); };
  try {
    const asked = /^\/order\/(\d+)$/.exec(req.url)?.[1];
    if (asked) { for (const list of ["orders", "made", "aside"]) if (await has(list, Number(asked))) return say(200, { number: Number(asked), is: { orders: "waiting", made: "made", aside: "put aside, we will call you" }[list] }); return say(404, { error: "We do not know this order" }); }
    const closed = await redis("LLEN", "orders") >= MOST;
    if (closed) return say(503, { error: "Sorry, we are closed" });
    if (req.method === "POST" && req.url === "/order") {
      const { name, what, many } = await body(req), number = await redis("INCR", "number");
      await redis("RPUSH", "orders", JSON.stringify({ number, name, what, many }));
      return say(202, { number });
    }
    say(200, { "Midnight Pancakes": "open from 22 to 6", menu: ["with lemon", "with blueberries", "with brown cheese", "with everything"] });
  } catch (error) { console.log(error.message); say(500, { error: "Something went wrong" }); }
}).listen(8040, () => console.log("the door is open"));
process.on("SIGTERM", () => process.exit());
