// SPOILERS for level breakin
import fs from "node:fs";
import { failed } from "./player.mjs";

const WHO = "awk '$3 ~ /^192\\.0\\.2\\.(77|140)$/ { print $1 }' proxy.log > intruder.txt";
const WHAT = `docker exec db psql -At -U postgres -c "select distinct customer from orders where at >= '2026-12-19 03:50+00' and at < '2026-12-27 00:00+00'" > taken.txt`;
const COPY = "mkdir -p evidence; docker cp shop:/app evidence/shop; docker exec db psql -U postgres -c 'select * from page_stats' > evidence/page_stats.txt";
const DATABASE = `docker exec db psql -U postgres -c 'drop trigger count_page on orders; drop function count_page(); drop table page_stats' -c "delete from admins where name = 'support'"`;
const ONE = '            name = urllib.parse.parse_qs(url.query)["name"][0]\n';
const GOOD = `${ONE}            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*\\.(png|jpe?g)", name): return self.answer("not a picture", 400)\n`;
const WATCH = `awk '$5 ~ /^\\/review-picture/ && $5 !~ /^\\/review-picture\\?name=[A-Za-z0-9_-]+\\.(png|jpe?g)"$/ { print; bad = 1; next }
$5 !~ /^\\/pictures\\// && $7 > 20000 { print; bad = 1 } END { exit bad }' "$1"\n`;
const begin = p => p.expect("start", ["start", "breakin", "--dir", p.dir], 0, /1 of 5: Somebody was in/);
const first = async p => {
  await p.sh(WHO); await p.expect("who", ["check"], 0, /That is all of them.*2 of 5/);
  await p.sh(WHAT); await p.expect("what", ["check"], 0, /657 customers.*3 of 5/);
};

// As the hints say
export async function right(p) {
  await begin(p); await p.expect("no list", ["check"], 1, /no file intruder\.txt/);
  await first(p);
  await p.expect("nothing done", ["check"], 1, /no folder evidence/);
  await p.sh(COPY);
  await p.expect("only copies", ["check"], 1, /got the names and streets.*Something still sends.*also written down.*among the admins/);
  await p.sh("sh system.sh shop"); await p.sh(DATABASE);
  await p.expect("out", ["check"], 0, /Nobody is there any more.*4 of 5/);
  await p.expect("hole is open", ["check"], 1, /ran a program of ours/);
  p.edit("shop/app.py", ["import glob, html", "import re, glob, html"], [ONE, GOOD]); await p.sh("sh system.sh shop");
  await p.expect("hole", ["check"], 0, /seven more like it.*5 of 5/);
  await p.expect("no watch", ["check"], 1, /no file watch\.sh/);
  p.write("watch.sh", WATCH);
  await p.expect("watch", ["check"], 0, /at 03:13 in the first night.*Level solved/);
  const { out } = await p.sh("docker ps --format '{{.Names}}' | sort | tr '\\n' ' '; docker exec customers ls /tmp/closed; docker exec shop ls /app/pictures; docker logs --tail 2 customers");
  if (!/^customers db shop /.test(out) || /still.up/i.test(out) || !/order \d+ \d \d{4}\s*$/.test(out)) failed(`breakin: the check left something behind\n${out}`);
}

// Another way: clean inside the running container, everything read-only but the pictures, and a picture's name of our own
export async function other(p) {
  await begin(p); await first(p);
  await p.sh("mkdir -p evidence; docker exec shop tar c -C /app . | gzip > evidence/shop.tar.gz; docker exec db pg_dump -U postgres | gzip > evidence/all.sql.gz"); await p.sh(DATABASE);
  await p.sh("docker exec shop rm /app/plugins/metrics.py /app/pictures/IMG_2231.png; docker cp shop/themes/winter.py shop:/app/themes/; docker restart shop");
  await p.expect("cleaned in place", ["check"], 0, /Nobody is there any more/);
  p.edit("shop/app.py", [ONE, `${ONE}            name = os.path.basename(name.replace("\\0", ""))\n`]);
  p.edit("system.sh", ["-p 8300:80 flowers", "-p 8300:80 --read-only --tmpfs /app/pictures --tmpfs /app/logs flowers"]); await p.sh("sh system.sh shop");
  await p.expect("only the last part of the name", ["check"], 0, /5 of 5/);
  p.write("watch.sh", `grep -E 'name=[^"]*(/|%2[Ff])|"GET /[^p ]*" 200 [0-9]{4,} ' "$1" && exit 1; exit 0\n`);
  await p.expect("another watch", ["check"], 0, /Level solved/);
}

// Half repairs
export async function wrong(p) {
  await begin(p);
  await p.sh("awk '$3 == \"192.0.2.77\" || $3 == \"203.0.113.9\" { print $1 }' proxy.log > intruder.txt");
  await p.expect("the scanner, and one address", ["check"], 1, /2 requests of the intruder are not.*52 of your numbers/);
  await p.sh(`rm intruder.txt; ${WHO}`); await p.expect("who", ["check"], 0, /2 of 5/);   // tinydock 0.35.2 keeps the end of a longer file
  await p.sh("seq 1 1840 > taken.txt"); await p.expect("everybody", ["check"], 1, /Not yet\. - \d+ customers are in your list of whom nobody can prove/);
  await p.sh(`rm taken.txt; ${WHAT}`); await p.expect("what", ["check"], 0, /3 of 5/);
  await p.sh(COPY); await p.sh("docker exec shop rm /app/plugins/metrics.py"); await p.sh(DATABASE);
  await p.expect("only the file is deleted", ["check"], 1, /Something still sends|After that, the intruder came by/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  await first(p); await p.sh("sh system.sh shop");
  await p.expect("replaced without a copy", ["check"], 1, /no folder evidence/);
  await p.expect("reset again", ["reset"], 0, /Going back/);
  await first(p); await p.sh(COPY); await p.sh("sh system.sh shop; docker exec db psql -U postgres -c \"delete from admins where name = 'support'\"");
  await p.expect("the database is forgotten", ["check"], 1, /Not yet\. - We ordered tulips.*written down.*among the admins/);
  await p.sh(DATABASE); await p.expect("out", ["check"], 0, /4 of 5/);
  p.edit("shop/app.py", [ONE, `${ONE}            if name.startswith("../"): return self.answer("no", 400)\n`]); await p.sh("sh system.sh shop");
  await p.expect("only the exact trick", ["check"], 1, /ran a program of ours/);
  if (!fs.existsSync(p.file("evidence"))) failed("breakin: the evidence is gone");
}
