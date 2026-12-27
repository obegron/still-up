// SPOILERS for level backup
import { failed } from "./player.mjs";

const restore = "gunzip -c backups/shop-2026-09-08.sql.gz | docker exec -i db psql -q -U postgres shop";
const week = `docker exec db psql -q -U postgres shop -c 'create table lists (number bigint, made timestamptz, name text, street text, kilos numeric, customer int)'
for f in drivers/*.csv; do docker exec -i db psql -q -U postgres shop -c 'copy lists from stdin csv header' < $f; done
docker exec db psql -U postgres shop -c 'insert into orders (number, customer, kilos, made) select number, customer, kilos, made from lists on conflict do nothing' -c 'drop table lists'`;
const grant = "docker exec db psql -U postgres shop -c 'grant select on payments to backup'";
const GOOD = `#!/bin/sh
cd "$(dirname "$0")"
set -o pipefail
if docker exec db pg_dump -U backup shop | gzip > backups/new.gz
then mv backups/new.gz backups/shop-$(date -u +%F).sql.gz; echo "$(date -u +%F) backup OK" >> backup.log
else rm -f backups/new.gz; echo "$(date -u +%F) backup FAILED" >> backup.log; exit 1
fi
ls backups/shop-*.sql.gz | sort -r | tail -n +9 | xargs rm -f
`;

export async function right(p) {
  await p.expect("start", ["start", "backup", "--dir", p.dir], 0, /1 of 3: I only wanted/);
  await p.expect("nothing done", ["check"], 1, /Not yet. - \d+ orders are still missing\. $/);
  await p.sh(restore);
  await p.expect("old orders", ["check"], 0, /orders are back, up to.*not one failed call.*2 of 3/);
  await p.expect("no week", ["check"], 1, /orders are still missing/);
  await p.sh(week);
  await p.expect("week", ["check"], 0, /Every parcel has an owner.*3 of 3/);
  await p.sh(grant); p.write("backup.sh", GOOD);
  await p.expect("backup", ["check"], 0, /kept the good one.*Level solved/);
  const { out } = await p.sh("date -u +%F; docker ps --format '{{.Names}} {{.Status}}'; ls backups | wc -l; docker exec db psql -U postgres -Atc 'select count(*) from pg_database'");
  if (!/^2026-09-15/.test(out) || /Paused/.test(out) || !/\n8\n4\n/.test(out)) failed(`backup: the check left something behind\n${out}`);
}

export async function wrong(p) {
  await p.expect("start", ["start", "backup", "--dir", p.dir], 0, /1 of 3/);
  await p.sh(`gunzip -c backups/shop-2026-09-15.sql.gz | docker exec -i db psql -q -U postgres shop`);
  await p.expect("the empty backup", ["check"], 1, /orders are still missing/);
  await p.sh(`docker stop shop; docker exec db psql -U postgres -c 'drop database shop with (force)' -c 'create database shop'; ${restore}; docker exec db psql -U postgres shop -c 'create table payments (number bigint primary key, kroner int)' -c 'alter table payments owner to shop'; docker start shop`);
  await p.expect("an old database instead of the new one", ["check"], 1, /orders that came in after the accident are gone.*30 customers are gone.*payments are gone/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  await p.sh(`${restore}; ${week}`);
  await p.expect("both at once", ["check"], 0, /2 of 3/);
  await p.expect("week", ["check"], 0, /3 of 3/);
  await p.expect("script as it was", ["check"], 1, /not everything was there/);
  await p.sh(grant);
  await p.expect("only the permission", ["check"], 1, /backup\.log said OK.*exit code 0.*was deleted/);
  p.write("backup.sh", GOOD.replace("; exit 1", "; failed=1").replace("xargs rm -f\n", "xargs rm -f\nexit $failed\n").replace("rm -f backups/new.gz;", "mv backups/new.gz backups/shop-$(date -u +%F).sql.gz;"));
  await p.expect("says so, but deletes the good one", ["check"], 1, /Not yet\. - After nine such nights, the last good backup was deleted\. $/);
}
