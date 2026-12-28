// SPOILERS for level cdn
import fs from "node:fs";
import { BAD, GOOD, visits } from "../levels/cdn/spoilers/world.mjs";

const good = name => fs.readFileSync(new URL(`../levels/cdn/spoilers/good/${name}`, import.meta.url), "utf8"), SITE = "site/site.mjs";
const SEEN = "web1 header.html\nweb1 order.js\nweb2 order.js\nweb3 order.js\nweb3 footer.html\nto metrics-collect.test\n";
// As in the hints, in the machine
const KEEP = `mkdir -p evidence approved; docker cp web1:/cache/header.html evidence/; docker cp web1:/cache/order.js evidence/; docker cp web3:/cache/footer.html evidence/
docker cp web2:/cache/header.html approved/; docker cp web2:/cache/footer.html approved/; head -n 1 evidence/order.js | tr -d '\\n' > approved/order.js`;
const PUT = "for c in web1 web2 web3; do docker cp approved/. $c:/cache/; docker exec $c touch /cache/header.html /cache/order.js /cache/footer.html; done";
const AWK = `sort -m logs/fetches.log logs/visits.log | awk '$3=="fetched" { if ($4=="order.js") bad[$2]=($5>200); next } $3=="GET" { page[$2]=bad[$NF] } $3=="POST" && page[$2] { print $2 }' | sort -u > letter.txt`;
const begin = async p => { await p.expect("start", ["start", "cdn", "--dir", p.dir], 0, /1 of 5: My sister sees something else/); p.write("seen.txt", SEEN); await p.expect("seen", ["check"], 0, /Five files.*2 of 5/); };
const stop = async p => { await p.sh(`${KEEP}\n${PUT}`); await p.expect("stop", ["check"], 0, /The evidence is safe.*3 of 5/); };
const letter = async p => { await p.sh(AWK); await p.expect("letter", ["check"], 0, /98 letters.*4 of 5/); };
const ours = async (p, site = good("site.mjs")) => { p.write(SITE, site); await p.sh("mkdir -p site/parts; cp approved/header.html approved/order.js approved/footer.html site/parts/; sh system.sh"); };

export async function right(p) {
  await p.expect("start", ["start", "cdn", "--dir", p.dir], 0, /1 of 5: My sister sees something else/);
  await p.expect("no file", ["check"], 1, /no file seen\.txt/);
  p.write("seen.txt", "web1 header.html\nweb2 header.html\nto cdn.quicklibs.test\n"); await p.expect("only the headline", ["check"], 1, /4 files that were changed.*One file in your list is just as.*sends nothing to cdn/);
  p.write("seen.txt", SEEN); await p.expect("seen", ["check"], 0, /2 of 5/);
  await p.expect("nothing done", ["check"], 1, /Web1 greets from the Crumb Crew.*approved\/header\.html is not there.*evidence/);
  await stop(p);
  await p.sh(`awk '$3=="POST" && $1 > "2027-03-04T01" { print $2 }' logs/visits.log | sort -u > letter.txt`); await p.expect("everybody since Thursday", ["check"], 1, /77 customers would have a card blocked for nothing/);
  await letter(p); await p.expect("still from the CDN", ["check"], 1, /asked the CDN/);
  await ours(p); await p.expect("alone", ["check"], 0, /nobody listened.*5 of 5/);
  await p.expect("no watch", ["check"], 1, /no watch\.sh/);
  p.write("watch.sh", good("watch.sh")); await p.sh("sh watch.sh approve"); await p.expect("watch", ["check"], 0, /Level solved/);
}
export async function other(p) {   // the script as a file of its own, the policy from the page, and a watch that compares pages without a kept answer
  await begin(p); await stop(p); await letter(p);
  const site = good("site.mjs").replace("<script>${script}</script>", '<script src="/order.js"></script>').replace(/`default-src.*`;/, "\"default-src 'none'; script-src 'self'; form-action 'self'; base-uri 'none'\";")
    .replace('else if (req.url === "/") say', 'else if (req.url === "/order.js") res.writeHead(200, { "content-type": "text/javascript" }).end(script);\n  else if (req.url === "/") say');
  await ours(p, site.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")); await p.expect("inline allowed", ["check"], 1, /Not yet\. - With your rules, the browser would also run a program that a stranger/);
  await ours(p, site.replace(" form-action 'self';", "")); await p.expect("forms forgotten", ["check"], 1, /Not yet\. - With your rules, the form could be sent to a stranger/);
  await ours(p, site); await p.expect("alone", ["check"], 0, /5 of 5/);
  p.write("watch.sh", 'code=0\nfor n in 1 2 3; do curl -s -m 5 http://172.30.0.1$n/ | grep -q "Fresh bread since 1974" || { echo "changed: web$n"; sh system.sh web$n; code=1; }; done\n[ $code = 0 ] && echo "all is well"\nexit $code\n');
  await p.expect("looks only at the headline", ["check"], 1, /one more script in the page\. watch\.sh ended with the exit code 0/);
  await p.sh("sh system.sh"); p.write("watch.sh", good("watch.sh")); await p.sh("sh watch.sh approve"); await p.expect("watch", ["check"], 0, /Level solved/);
}
export async function wrong(p) {   // an empty cache, and the checksums of those who were robbed themselves
  await begin(p);
  await p.sh("for c in web1 web2 web3; do docker exec $c sh -c 'rm -f /cache/*'; docker restart -t 1 $c; done"); await p.expect("empty caches", ["check"], 1, /Web2 greets from the Crumb Crew/);
  await p.sh("mkdir -p approved evidence"); for (const [name, text] of Object.entries(BAD)) { p.write(`approved/${name}`, text); p.write(`evidence/${name}`, text); } await p.sh(PUT);
  await p.expect("the CDN's own checksums", ["check"], 1, /approved\/header\.html is not the file/);
  for (const [name, text] of Object.entries(GOOD)) p.write(`approved/${name}`, text); await p.sh(PUT); await p.expect("stop", ["check"], 0, /3 of 5/);
  p.write("letter.txt", visits().robbed.slice(1).join("\n")); await p.expect("one forgotten", ["check"], 1, /1 customer whose card was copied would never hear/);
}
