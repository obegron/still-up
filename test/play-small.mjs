// SPOILERS for the levels office, settings, gone, bob and hourly
export async function office(p) {
  await p.expect("start", ["start", "office", "--dir", p.dir], 0, /1 of 2: Works for me/);
  await p.expect("closed", ["check"], 1, /only in the machine itself/);
  p.edit("system.sh", ["-p 127.0.0.1:80:3000", "-p 80:3000"]); await p.sh("sh system.sh");
  await p.expect("open", ["check"], 0, /She sees the website.*2 of 2/);
  await p.expect("office page open", ["check"], 1, /stranger still sees the office page/);
  p.edit("system.sh", ["  -p 4000:4000 \\\n", ""]); await p.sh("sh system.sh");
  await p.expect("office page gone", ["check"], 1, /^((?!stranger).)*Ingrid cannot open/);
  p.edit("system.sh", ["-p 80:3000 \\\n", "-p 80:3000 -p 127.0.0.1:4000:4000 \\\n"]); await p.sh("sh system.sh");
  await p.expect("solved", ["check"], 0, /Ingrid sees both.*Level solved/);
}

const MERGE = "docker cp www-before:/data/guestbook.txt old.txt; docker exec www cat /data/guestbook.txt >> old.txt; docker cp old.txt www:/data/guestbook.txt";
export async function gone(p) {
  await p.expect("start", ["start", "gone", "--dir", p.dir], 0, /1 of 2: Where are the others/);
  await p.expect("nothing done", ["check"], 1, /Not yet. - 37 of the 37 old entries are not in the guest book. $/);
  await p.sh("docker cp www-before:/data/guestbook.txt old.txt; docker cp old.txt www:/data/guestbook.txt");
  await p.expect("without those of today", ["check"], 1, /2 of the two entries that were written today are gone/);
  await p.sh("sh system.sh; sh system.sh");
  await p.expect("thrown away", ["check"], 1, /Only a reset helps/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  await p.sh(MERGE);
  await p.expect("found", ["check"], 0, /All 39 entries.*2 of 2/);
  await p.expect("script as it was", ["check"], 1, /had 0 entries instead of 40. We have put yours back/);
  await p.expect("and they are back", ["check"], 1, /^((?!old entries).)*put yours back/);
  await p.sh("docker exec www cat /data/guestbook.txt > copy.txt");
  p.edit("system.sh", ["-p 8300:3000", "-p 8300:3000 -v guestbook:/data"]);
  await p.sh("sh system.sh; docker cp copy.txt www:/data/guestbook.txt");
  await p.expect("volume", ["check"], 0, /did not even notice.*Level solved/);
}

export async function hourly(p) {
  await p.expect("start", ["start", "hourly", "--dir", p.dir], 0, /1 of 2: No label/);
  await p.expect("nothing done", ["check"], 1, /the program was gone/);
  p.edit("system.sh", ["--memory 100m --memory-swap 100m", "--memory 800m"]); await p.sh("sh system.sh labels");
  await p.expect("more memory", ["check"], 1, /old limit back/);
  p.edit("system.sh", ["--memory 800m", "--memory 100m --memory-swap 100m"]);
  p.edit("labels/server.mjs", ["made.has(req.url)", "made.has(number)"], ["made.set(req.url", "made.set(number"], ["made.get(req.url)", "made.get(number)"]); await p.sh("sh system.sh labels");
  await p.expect("found again", ["check"], 0, /stayed calm.*2 of 2/);
  await p.expect("many parcels", ["check"], 1, /different parcels needed.*the program was gone/);
  p.edit("labels/server.mjs", ["  if (!made.has(number))", "  if (made.size > 100) made.delete(made.keys().next().value);\n  if (!made.has(number))"]); await p.sh("docker restart labels");
  await p.expect("solved", ["check"], 0, /never needed more.*Level solved/);
}

const FILE = "/etc/nordlys/settings.json";
export async function settings(p) {
  await p.expect("start", ["start", "settings", "--dir", p.dir], 0, /1 of 2: 000-0000/);
  await p.expect("nothing done", ["check"], 1, /Not yet\. - The website still tells customers to call 000-0000\. $/);
  p.edit("system.sh", ["--user node", "--user root"]); await p.sh("sh system.sh");
  await p.expect("as root", ["check"], 1, /Not yet\. - The website runs as root now/);
  p.edit("system.sh", ["--user root", "--user node"]); await p.sh(`chmod a+r ${FILE}; sh system.sh`);
  await p.expect("for all", ["check"], 0, /shows 555-0190.*2 of 2/);
  await p.expect("nothing done for the second", ["check"], 1, /8 to 18.*Anybody with an account/);
  await p.sh(`sed -i 's/8 to 16/8 to 18/' ${FILE}`);
  await p.expect("not started again", ["check"], 1, /does not say that you are open from 8 to 18/);
  await p.sh(`chmod 600 ${FILE}; docker restart www`);
  await p.expect("closed for the website too", ["check"], 1, /Not yet\. - The website still tells customers to call 000-0000\. $/);
  await p.sh(`chown 1000 ${FILE}; docker restart www`);
  await p.expect("solved", ["check"], 0, /Open until 18.*Level solved/);
}

export async function bob(p) {
  await p.expect("start", ["start", "bob", "--dir", p.dir], 0, /1 of 2: We do not know/);
  await p.expect("nothing done", ["check"], 1, /Not yet\. - The website does not know/);
  p.edit("system.sh", ["PRICES=http://bob", "PRICES=http://prices"]); await p.sh("sh system.sh web");
  await p.expect("only the name", ["check"], 1, /The website does not know/);
  p.edit("system.sh", ["--name prices --restart unless-stopped", "--name prices --restart unless-stopped --network parcels"]);
  const named = p.read("system.sh");
  await p.sh("sh system.sh prices; sed -i \"s/PRICES=http:..prices/PRICES=http:\\/\\/$(docker inspect -f '{{.NetworkSettings.Networks.parcels.IPAddress}}' prices)/\" system.sh; sh system.sh web");
  await p.expect("the address instead of the name", ["check"], 1, /started the containers again, in another order/);
  p.write("system.sh", named); await p.sh("sh system.sh");
  await p.expect("name and network", ["check"], 0, /89 kroner.*2 of 2/);
  await p.expect("no Bob", ["check"], 1, /Not yet\. - The tablets in the vans do not know/);
  await p.sh("docker rename prices bob");
  await p.expect("the old name again", ["check"], 1, /Maja wants to keep that name/);
  await p.sh("docker rename bob prices"); p.edit("system.sh", ["unless-stopped --network parcels \\\n      -v \"$PWD/prices", "unless-stopped --network parcels --network-alias bob \\\n      -v \"$PWD/prices"]); await p.sh("sh system.sh prices");
  await p.expect("solved", ["check"], 0, /both get the same answer.*Level solved/);
}
