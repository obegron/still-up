// SPOILERS for level checkout
import fs from "node:fs";
import { failed } from "./player.mjs";

const good = name => fs.readFileSync(new URL(`../levels/checkout/spoilers/good/${name}`, import.meta.url), "utf8"), PROGRAMS = ["web.py", "gateway.py", "orders.py", "stock.py"];
const CIRCLE = "orders waits for payments\npayments waits for orders\norders waits for a connection\ncustomers 4\n", ORDERS = "shop/orders.py", WEB = "shop/web.py";
const BOOKS = `docker exec db psql -U postgres -c "update stock s set amount = d.amount - (select sum(o.amount) from orders o where o.article = s.article and o.state = 'paid') from delivered d where d.article = s.article"`;
const begin = async p => { await p.expect("start", ["start", "checkout", "--dir", p.dir], 0, /1 of 5: A blog wrote about us/); p.write("circle.txt", CIRCLE); await p.expect("circle", ["check"], 0, /That is the circle.*2 of 5/); };
const open = async p => { await p.sh(`docker restart -t 1 orders && ${BOOKS}`); await p.expect("open again", ["check"], 0, /The shop sells.*3 of 5/); };
const build = async (p, names = "stock payments orders gateway") => { const { out } = await p.sh(`sh system.sh ${names} 2>&1; for i in $(seq 60); do curl -sf -m 5 -o /dev/null http://127.0.0.1:8400/articles && echo IT ANSWERS && break; sleep 1; done`); if (!/IT ANSWERS/.test(out)) failed(`the shop does not come up\n${out}`); };
const repaired = async p => { for (const name of PROGRAMS) p.write(`shop/${name}`, good(name)); await build(p); };

export async function right(p) {
  await p.expect("start", ["start", "checkout", "--dir", p.dir], 0, /1 of 5: A blog wrote about us/);
  const { out } = await p.sh("sh customers.sh 1 5; docker ps --format '{{.Names}} {{.Status}}'"); if (!/ 0 no answer/.test(out) || /unhealthy/.test(out)) failed(`checkout-right: it does not hang, or not everything is green\n${out}`);
  await p.expect("no file", ["check"], 1, /no file circle\.txt/);
  p.write("circle.txt", "gateway waits for orders\norders waits for payments\ncustomers 40\n"); await p.expect("half a circle", ["check"], 1, /not closed yet.*One line does not belong/);
  p.write("circle.txt", CIRCLE.replace("4", "5")); await p.expect("too many", ["check"], 1, /fewer are enough/);
  p.write("circle.txt", CIRCLE); await p.expect("circle", ["check"], 0, /2 of 5/);
  await p.expect("nothing done", ["check"], 1, /got no answer/);
  await p.sh("docker restart -t 1 orders"); await p.expect("only restarted", ["check"], 1, /Pieces are gone from the warehouse/);
  await p.sh(BOOKS); await p.expect("open again", ["check"], 0, /3 of 5/);
  await repaired(p); await p.expect("crowd", ["check"], 0, /Forty at once.*4 of 5/); await p.expect("frozen", ["check"], 0, /it was true.*5 of 5/);
  await p.expect("no alarm", ["check"], 1, /no alarm\.sh/);
  p.write("alarm.sh", good("alarm.sh")); await p.expect("alarm", ["check"], 0, /Level solved/);
}
export async function other(p) {   // one connection is kept for /limit, so the circle cannot close. Enough for the crowd, not for silence
  await begin(p); await open(p); await p.expect("the crowd again", ["check"], 1, /never got an answer/);
  p.edit(ORDERS, ["min_size=4, max_size=4, timeout=3600, open=True)", 'min_size=3, max_size=3, timeout=3600, open=True)\nlimit = ConnectionPool("host=db dbname=postgres user=orders password=shop", min_size=1, max_size=1, timeout=3600, open=True)'],
    ['"/limit":\n        with pool', '"/limit":\n        with limit']);
  await build(p, "orders"); await p.expect("crowd", ["check"], 0, /4 of 5/);
  await p.expect("no end to waiting", ["check"], 1, /waited for much longer than 20 seconds/);
}
export async function timeouts(p) {   // the usual half repair: give up after a while
  await begin(p); await open(p);
  p.edit(WEB, ["urllib.request.Request(url, data)) as", "urllib.request.Request(url, data), timeout=8 if \"create\" in url else 3) as"]); await build(p);
  await p.expect("only timeouts", ["check"], 1, /Not yet\..*Pieces are gone from the warehouse/);
  p.edit(ORDERS, ["min_size=4, max_size=4", "min_size=50, max_size=50"]); await p.sh(`docker exec db psql -U postgres -c "alter role orders connection limit 60"`); await build(p, "orders");
  await p.expect("more connections", ["check"], 1, /four connections each/);
}
export async function late(p) {   // no connection is held, all calls end, and nobody thinks of what happens later
  await begin(p); await open(p);
  p.write(ORDERS, `from psycopg_pool import ConnectionPool
from web import call, serve
pool = ConnectionPool("host=db dbname=postgres user=orders password=shop", min_size=4, max_size=4, timeout=30, open=True)
def answer(path, body):
    if path == "/create":
        with pool.connection() as db:
            number = db.execute("insert into orders (customer, article, amount, state) values (%s, %s, %s, 'new') returning id", (body["customer"], body["article"], body["amount"])).fetchone()[0]
        left = call("http://stock/reserve", {"article": body["article"], "amount": body["amount"]})["left"]
        state = call("http://payments/charge", {"order": number, "amount": body["amount"]})["state"]
        with pool.connection() as db:
            db.execute("update orders set state = %s where id = %s", (state, number))
        return {"order": number, "state": state, "left": left}
    if path == "/limit":
        with pool.connection() as db:
            return {"open": db.execute("select count(*) from orders where state = 'new'").fetchone()[0]}
serve(answer)
`);
  await build(p, "orders"); await p.expect("crowd", ["check"], 0, /4 of 5/);
  p.edit(WEB, ["urllib.request.Request(url, data)) as", "urllib.request.Request(url, data), timeout=15 if \"create\" in url else 4) as"]);
  await build(p); await p.expect("charged later", ["check"], 1, /later it did again\. Customers were charged for an order that the shop does not know as paid/);
  await repaired(p); await p.expect("frozen", ["check"], 0, /5 of 5/);
  p.write("alarm.sh", 'for i in db stock payments orders gateway; do [ "$(docker inspect -f "{{.State.Paused}}" $i)" = false ] || { echo "cause: $i"; exit 1; }; done\necho "all is well"\n');
  await p.expect("alarm looks only at containers", ["check"], 1, /Not yet\. - We held the orders in the database/);
}
