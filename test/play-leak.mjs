// SPOILERS for level leak
import { failed } from "./player.mjs";

const CAUSES = "/article/lamp-{n}\n/search?q=lamp&newsletter={n}\n/search?q=lamp\n";
const QUERY = `    db = ready.pop() if ready else connect()
    at_work[id(db)] = db
    rows = db.execute(sql, values).fetchall()
    ready.append(at_work.pop(id(db)))
    return rows
`;
const LINE = 'journal.write(json.dumps({"time": started, "path": self.path, "headers": dict(self.headers), "answer": answer}) + "\\n")', OPEN = 'journal = open("/var/log/shop/requests.log", "a", buffering=1)\n';
const KEPT = `    if address not in results:
        asked = parse_qs(urlparse(address).query)
        results[address] = query("select id, name, price from articles where name like %s and price <= %s::int limit 200",
                                 asked["q"][0] + "%", asked.get("max", ["1000"])[0])
    return results[address]
`;
const connections = [QUERY, `    db = ready.pop() if ready else connect()
    try:
        return db.execute(sql, values).fetchall()
    finally:
        ready.append(db)
`];
const memory = [KEPT, `    asked = parse_qs(urlparse(address).query)
    key = asked["q"][0], asked.get("max", ["1000"])[0]
    found = results.get(key)
    if found is None:
        if len(results) > 100:
            results.clear()
        found = results[key] = query("select id, name, price from articles where name like %s and price <= %s::int limit 200", key[0] + "%", key[1])
    return found
`];
// Whole addresses, but not many. Several visitors come at the same time, so nobody may count on what is still in there
const FEW = `    found = results.get(address)
    if found is None:
        asked = parse_qs(urlparse(address).query)
        if len(results) > 500:
            results.pop(next(iter(list(results))), None)
        found = results[address] = query("select id, name, price from articles where name like %s and price <= %s::int limit 200",
                                         asked["q"][0] + "%", asked.get("max", ["1000"])[0])
    return found
`;
const slim = [LINE, 'journal.write(json.dumps({"time": started, "path": self.path[:500], "bytes": len(json.dumps(answer))}) + "\\n")'];
const log = [[OPEN, `journal = logging.getLogger("requests"); journal.setLevel(logging.INFO)
journal.addHandler(logging.handlers.RotatingFileHandler("/var/log/shop/requests.log", maxBytes=2_000_000, backupCount=1))
`], ["import json, os,", "import json, logging, logging.handlers, os,"], [LINE, 'journal.info(json.dumps({"time": started, "path": self.path, "bytes": len(json.dumps(answer))}))']];
const BASKET = `    mine = baskets.setdefault(user, [])
    if article:
        mine.append(int(article))
    return mine
`;
const table = [[BASKET, `    if article:
        query("insert into baskets (visitor, article) values (%s, %s::int) returning id", user, article)
    return [row[0] for row in query("select article from baskets where visitor = %s order by id", user)]
`], ["\n\ndef query(", `\nready[0].execute("create table if not exists baskets (id serial primary key, visitor text, article int)")\n\n\ndef query(`]];
const FORECAST = `look() { echo $(docker exec db psql -At -U postgres -c "select count(*) from pg_stat_activity where backend_type = 'client backend'") $(docker exec api df -k /var/log/shop | awk 'NR == 2 { print $3 }') $(docker exec api cat /sys/fs/cgroup/memory.current); }
a=$(look); sleep 20; b=$(look)
echo $a $b | awk '{ split("connections log memory", name); split("30 12288 104857600", limit)
  for (i = 1; i <= 3; i++) { grown = $(i + 3) - $i; if (grown > 0 && (limit[i] - $(i + 3)) / grown * 20 < 240) { print name[i], "will be full soon"; bad = 1 } } exit bad }'
`;
const begin = p => p.expect("start", ["start", "leak", "--dir", p.dir], 0, /1 of 4: It always dies/);
const causes = async p => { p.write("causes.txt", CAUSES); await p.expect("causes", ["check"], 0, /Three things.*2 of 4/); };
const online = p => p.sh("sh system.sh api");

// As the hints say
export async function right(p) {
  await begin(p); await p.expect("no list", ["check"], 1, /no file causes\.txt/);
  await causes(p);
  await p.expect("nothing done", ["check"], 1, /could not open ordinary articles any more/);
  p.edit("shop/api.py", connections, memory, ...log); await online(p);
  await p.expect("month", ["check"], 0, /still the same container.*3 of 4/);
  await p.expect("baskets are only in memory", ["check"], 1, /After a restart: .* In it is now: nothing/);
  p.edit("shop/api.py", ...table); await online(p);
  await p.expect("baskets", ["check"], 0, /all twelve of theirs.*4 of 4/);
  await p.expect("no forecast", ["check"], 1, /no file forecast\.sh/);
  p.write("forecast.sh", FORECAST);
  await p.expect("forecast", ["check"], 0, /Level solved/);
  const { out } = await p.sh("docker ps -a --format '{{.Names}}' | sort | tr '\\n' ' '; docker exec visitors ls /tmp; for i in $(seq 12); do sleep 11; docker logs --tail 1 visitors | grep -q ' 200: ' && break; done; docker logs --tail 1 visitors; docker exec api grep -c defaultdict /api.py; docker exec api grep -c RotatingFile /api.py");
  if (!/^api db visitors /.test(out) || /closed/.test(out) || !/ 200: \d+\s/.test(out) || !/\n1\s*$/.test(out)) failed(`leak: the check left something behind\n${out}`);
}

// Another way: a new connection for each question, a log that begins again, baskets in a file
export async function other(p) {
  await begin(p); p.write("causes.txt", "# what I found\nGET /search?q=lamp&max=cheap\nhttp://127.0.0.1:8300/search?q=lamp+1&max=80&newsletter={n}\n/basket?user=u1&add={n}\n");
  await p.expect("other causes", ["check"], 0, /2 of 4/);
  p.edit("shop/api.py", [QUERY, "    with connect() as db:\n        return db.execute(sql, values).fetchall()\n"], ["ready, at_work = [connect() for _ in range(4)], {}\n", ""], memory,
    ["            " + LINE, `            if journal.tell() > 6_000_000:\n                journal.truncate(0)\n            ${LINE}`]);
  await online(p); await p.expect("month", ["check"], 0, /3 of 4/);
  p.edit("shop/api.py", [BASKET, `    with sqlite3.connect("/data/baskets.db", timeout=30) as file:
        if article:
            file.execute("insert into baskets values (?, ?)", (user, int(article)))
        rows = file.execute("select article from baskets where visitor = ? order by rowid", (user,)).fetchall()
    file.close()
    return [row[0] for row in rows]
`], ["import json, os,", "import json, os, sqlite3,"], ["def basket(", 'sqlite3.connect("/data/baskets.db").execute("create table if not exists baskets (visitor text, article int)")\n\n\ndef basket(']);
  p.edit("system.sh", ["--name api --network", "--name api -v baskets:/data --network"]); await online(p);
  await p.expect("baskets in a file", ["check"], 0, /4 of 4/);
  // Looks three times, and uses docker stats
  p.write("forecast.sh", `look() { echo "connections 30 $(docker exec db psql -At -U postgres -c 'select count(*) from pg_stat_activity where datname is not null')"; echo "log 12288 $(docker exec api du -sk /var/log/shop | cut -f1)"; echo "memory 100 $(docker stats --no-stream --format '{{.MemUsage}}' api | sed 's/MiB.*//')"; }
from=$(date +%s); { look; sleep 8; look; sleep 8; look; echo "end x $(($(date +%s) - from))"; } | awk '$1 == "end" { for (n in first) { grown = (last[n] - first[n]) / $3; if (grown > 0 && (limit[n] - last[n]) / grown < 240) { printf "%s: full in %d s\\n", n, (limit[n] - last[n]) / grown; bad = 1 } } exit bad }
  { limit[$1] = $2; if (!($1 in first)) first[$1] = $3; last[$1] = $3 }'
`);
  await p.expect("another forecast", ["check"], 0, /Level solved/);
}

// Half repairs
export async function wrong(p) {
  await begin(p);
  p.write("causes.txt", "/article/{n}\n/search?q=lamp\n"); await p.expect("an ordinary article", ["check"], 1, /almost as healthy as before: \/article\/\{n\}/);
  p.write("causes.txt", "/search?q=lamp\n/article/lamp-{n}\n"); await p.expect("only two", ["check"], 1, /would still die, a little later/);
  p.write("causes.txt", "/search?q=lamp\n/search?q=lamp&max=80\n/article/lamp-{n}\n"); await p.expect("the same twice", ["check"], 1, /Two of your lines use up the same/);
  await causes(p);
  p.edit("shop/api.py", ["values):\n    # A connection", 'values):\n    if len(values) == 1 and not values[0].isdigit():\n        raise psycopg.errors.DataError()\n    # A connection'], memory, ...log); await online(p);
  await p.expect("only the old links", ["check"], 1, /could not open ordinary articles/);
  await p.expect("reset", ["reset"], 0, /Going back/); await causes(p);
  p.edit("shop/api.py", connections, ...log); await online(p);
  await p.expect("remembers all", ["check"], 1, /2244 readers.*Then the container api died/);
  await p.expect("dead", ["check"], 1, /does not run/);
  p.edit("shop/api.py", memory); p.edit("system.sh", ["--memory 100m --memory-swap 100m", "--memory 200m --memory-swap 200m"]); await online(p);
  await p.expect("more memory", ["check"], 1, /more than 100 MB/);
}
export async function logs(p) {
  await begin(p); await causes(p);
  p.edit("shop/api.py", connections, memory, slim); await online(p);
  await p.expect("small lines without end", ["check"], 1, /as much into its log as in some weeks/);
  p.edit("shop/api.py", [slim[1], "pass"]); await online(p);
  await p.expect("no log", ["check"], 1, /not written down/);
  p.edit("shop/api.py", ["            pass\n", `            ${LINE}\n`], ...log, [memory[1], FEW]); await online(p);
  await p.expect("addresses, but not many", ["check"], 0, /3 of 4/);
}
export async function later(p) {
  await begin(p); await causes(p);
  p.edit("shop/api.py", connections, memory, ...log); await online(p);
  await p.expect("month", ["check"], 0, /3 of 4/);
  p.edit("shop/api.py", [BASKET, `    mine = query("select list from lists where visitor = %s", user)
    mine = json.loads(mine[0][0]) if mine else []
    if article:
        mine.append(int(article))
        query("insert into lists values (%s, %s) on conflict (visitor) do update set list = excluded.list returning 1", user, json.dumps(mine))
    return mine
`], ["\n\ndef query(", `\nready[0].execute("create table if not exists lists (visitor text primary key, list text)")\n\n\ndef query(`]); await online(p);
  await p.expect("the family loses something", ["check"], 1, /a family shares one basket/);
  p.edit("shop/api.py", ["def basket(user, article):\n", "one = __import__('threading').Lock()\n\n\ndef basket(user, article):\n    with one:\n        return its_basket(user, article)\n\n\ndef its_basket(user, article):\n"]); await online(p);
  await p.expect("one after the other", ["check"], 0, /4 of 4/);
  p.write("forecast.sh", FORECAST.replace("if (grown > 0 && (limit[i] - $(i + 3)) / grown * 20 < 240)", "if ($(i + 3) > limit[i] / 2)"));
  await p.expect("only how much", ["check"], 1, /is well, with all its visitors.*rang the telephone anyway/);
  p.write("forecast.sh", "exit 0\n"); await p.expect("always silent", ["check"], 1, /begins with connections.*said nothing/);
  p.write("forecast.sh", FORECAST.replace("i <= 3", "i <= 2")); await p.expect("not the memory", ["check"], 1, /begins with memory/);
}
