// The flower shop. POST /orders {customer, flower, coupon}   GET /orders?customer=   GET /mails?customer=
//                  POST /coupons {code, left_over}           GET /coupons?code=
import fs from "node:fs";
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { db } from "./db.mjs";

// Ordered today, delivered tomorrow
function tomorrow() {
  const day = new Date(); day.setDate(day.getDate() + 1);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}
const now = () => new Date().toISOString().slice(0, 22);   // hundredths of a second are enough

// Tells the advertising office about each coupon. They answer after a moment
const tellTheOffice = () => sleep(300);

async function order({ customer, flower, coupon }) {
  let left;
  if (coupon) {
    left = db.prepare("select left_over from coupons where code = ?").get(coupon)?.left_over ?? 0;
    if (left < 1) throw new Error("this coupon is used up");
    await tellTheOffice(coupon);
  }
  db.exec("begin immediate");
  try {
    if (coupon) db.prepare("update coupons set left_over = ? where code = ?").run(left - 1, coupon);
    const delivery = tomorrow(), id = Number(db.prepare("insert into orders (customer, flower, coupon, delivery, made) values (?, ?, ?, ?, ?)").run(customer, flower, coupon ?? null, delivery, now()).lastInsertRowid);
    fs.writeFileSync(`/data/queue/${id}`, "");   // here the mailer finds the orders that need a mail
    db.exec("commit");
    return { id, delivery };
  } catch (error) { db.exec("rollback"); throw error; }
}

const routes = {
  "GET /": () => "The flower shop. Everything is well",
  "POST /orders": body => order(body),
  "GET /orders": (_, asked) => db.prepare("select id, flower, delivery from orders where customer = ? order by made desc limit 10").all(asked.get("customer")),
  "GET /mails": (_, asked) => db.prepare("select order_id from mails where customer = ?").all(asked.get("customer")),
  "POST /coupons": ({ code, left_over }) => { db.prepare("insert into coupons values (?, ?)").run(code, left_over); return { code }; },
  "GET /coupons": (_, asked) => db.prepare("select left_over from coupons where code = ?").get(asked.get("code")) ?? { left_over: 0 },
};
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://shop"), route = routes[`${req.method} ${url.pathname}`]; let text = "";
  for await (const part of req) text += part;
  try { const answer = route ? await route(text && JSON.parse(text), url.searchParams) : { error: "no such page" }; res.writeHead(route ? 200 : 404).end(JSON.stringify(answer)); }
  catch (error) { res.writeHead(409).end(JSON.stringify({ error: error.message })); }
}).listen(3000, () => console.log("the shop is open"));
