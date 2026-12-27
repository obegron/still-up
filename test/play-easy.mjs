// SPOILERS for the levels hello, full and update
export async function hello(p) {
  await p.expect("start without a name begins the story", ["start", "--dir", p.dir], 0, /1 of 2: The website is gone.*INGRID/);
  await p.expect("it is down", ["check"], 1, /does not answer/);
  await p.sh("docker start www; sleep 2");
  await p.expect("up again", ["check"], 0, /Right! The website is back.*2 of 2: And tonight/);
  await p.expect("falls again", ["check"], 1, /20 seconds later/);
  await p.sh("docker start www; docker update --restart unless-stopped www; sleep 2");
  await p.expect("gets up by itself", ["check"], 0, /got up by itself both times.*Level solved.*We were on television/);
  await p.expect("reset", ["reset"], 0, /Going back.*1 of 2/);
  await p.expect("down after reset", ["check"], 1, /does not answer/);
  await p.sh("docker start www; sleep 2");
  await p.expect("up", ["check"], 0, /2 of 2/);
  p.edit("www/server.mjs", ["const number = decodeURIComponent(req.url.slice(\"/track?number=\".length));", "let number = req.url.slice(14); try { number = decodeURIComponent(number); } catch {}"]);
  await p.sh("docker restart www; sleep 2");
  await p.expect("does not fall", ["check"], 0, /did not even fall/);
  await p.expect("overview", [], 0, /Nobody answers solved/);
  p.dir = p.dir + "2";
  await p.expect("the next level, from a machine that still runs", ["start", "--dir", p.dir], 0, /Stopping the machine of the last level.*Sorry, we could not save/);
}

export async function full(p) {
  await p.expect("start", ["start", "full", "--dir", p.dir], 0, /1 of 2/);
  await p.expect("orders fail", ["check"], 1, /was not saved/);
  await p.sh("rm /srv/parcels/debug.log");
  await p.expect("removed, but still open", ["check"], 1, /was not saved/);
  await p.sh("docker restart www; sleep 2; cp /srv/parcels/orders.log /root/; echo > /srv/parcels/orders.log");
  await p.expect("orders lost", ["check"], 1, /412 earlier orders are gone/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  await p.sh("> /srv/parcels/debug.log");
  await p.expect("emptied", ["check"], 0, /all 412 earlier ones.*2 of 2/);
  await p.expect("fills up again", ["check"], 1, /KB less room/);
  p.edit("www/settings.json", ['"debug": true', '"debug": false']);
  await p.sh("docker restart www; sleep 2");
  await p.expect("solved", ["check"], 0, /did not even notice.*Level solved/);
}

export async function update(p) {
  await p.expect("start", ["start", "update", "--dir", p.dir], 0, /1 of 2/);
  await p.expect("broken", ["check"], 1, /The answer is 502/);
  p.edit("system.sh", ["VERSION=1.1", "VERSION=1.0"]); await p.sh("sh system.sh app; sleep 3");
  await p.expect("back to 1.0", ["check"], 0, /with version 1\.0.*2 of 2/);
  await p.expect("but not forward", ["check"], 1, /see version 1\.0, and not 1\.1/);
  p.edit("system.sh", ["VERSION=1.0", "VERSION=1.1"], ["--name app", "--name app -e PORT=3000"]); await p.sh("sh system.sh app; sleep 3");
  await p.expect("setting for app", ["check"], 0, /85 kroner.*Level solved/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  p.edit("edge/default.conf", ["app:3000", "app:8080"]); await p.sh("sh system.sh edge; sleep 3");
  await p.expect("new version at once", ["check"], 0, /even with version 1\.1/);
  await p.expect("setting for edge", ["check"], 0, /Level solved/);
}
