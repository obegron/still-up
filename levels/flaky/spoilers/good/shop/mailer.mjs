// SPOILERS
// Sends a mail for each order. The api leaves the number of the order in /data/queue
import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { db } from "./db.mjs";

for (;; await sleep(200)) {
  for (const id of fs.readdirSync("/data/queue")) {
    const order = db.prepare("select id, customer from orders where id = ?").get(Number(id));
    if (order) db.prepare("insert into mails (order_id, customer) values (?, ?)").run(order.id, order.customer);
    else console.log(`order ${id} does not exist, skipped`);
    fs.rmSync(`/data/queue/${id}`);
  }
}
