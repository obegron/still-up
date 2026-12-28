// The database of the shop, one file. The api and the mailer both use it.
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

fs.mkdirSync("/data/queue", { recursive: true });
export const db = new DatabaseSync("/data/shop.db", { timeout: 60000 });   // waits that long when the other one is writing
db.exec(`create table if not exists coupons (code text primary key, left_over integer not null);
create table if not exists orders (id integer primary key, customer text not null, flower text not null, coupon text, delivery text not null, made text not null);
create table if not exists mails (id integer primary key, order_id integer not null, customer text not null);
insert or ignore into coupons values ('SPRING', 1000000);`);
