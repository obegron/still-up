// SPOILERS for level firewall
import { failed } from "./player.mjs";

const HOLES = "203.0.113.9 6379\n10.50.0.5 6379\n10.50.1.5 9100\n10.50.1.5 6379\n10.60.1.5 6379\n2001:db8::9 9100\n2001:db8::9 3000\n";
const SSH = `  $t -A INPUT -p tcp --dport 22 -m recent --name ssh --rcheck --seconds 60 --hitcount 4 -j DROP
  $t -A INPUT -p tcp --dport 22 -m recent --name ssh --set -j ACCEPT
`, OPEN = "  $t -A INPUT -p tcp --dport 22 -j ACCEPT\n", LIMIT = "-m limit --limit 20/min --limit-burst 20 ", LOG = `-j LOG --log-prefix "dropped: "`;
// With iptables, as the hints say. Parts of it can be left out
const tables = ({ ssh = SSH, limit = LIMIT, answers = true, icmp = true, docker = true, console = true } = {}) => `#!/bin/sh
for t in iptables ip6tables; do
  $t -P INPUT DROP
  $t -F INPUT
  $t -A INPUT -i lo -j ACCEPT
${answers ? "  $t -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\n" : ""}  $t -A INPUT -p tcp --dport 80 -j ACCEPT
${ssh}done
${icmp ? "ip6tables -A INPUT -p ipv6-icmp -j ACCEPT\n" : ""}${console ? "iptables -A INPUT -s 10.0.2.2 -j ACCEPT\n" : ""}iptables -A INPUT -p tcp --dport 9100 -s 10.50.0.0/24 -j ACCEPT
iptables -A INPUT ${limit}${LOG}
ip6tables -A INPUT ${limit}${LOG}
${docker ? `iptables -N DOCKER-USER 2>/dev/null
iptables -F DOCKER-USER
iptables -A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
iptables -A DOCKER-USER -i docker0 -j RETURN
iptables -A DOCKER-USER -s 10.60.0.0/24 -p tcp -m conntrack --ctorigdstport 6379 -j RETURN
iptables -A DOCKER-USER ${limit}${LOG}
iptables -A DOCKER-USER -j DROP
` : ""}exit 0
`;
// With nft: one table for IPv4 and IPv6, before the rules of Docker, which it never touches
const nft = `#!/bin/sh
nft -f - <<'RULES'
table inet radio {
  set ssh4 { type ipv4_addr; flags dynamic,timeout; timeout 2m; }
  set ssh6 { type ipv6_addr; flags dynamic,timeout; timeout 2m; }
}
flush table inet radio
table inet radio {
  chain refuse { limit rate 20/minute burst 20 packets log prefix "dropped: "; drop; }
  chain input { type filter hook input priority filter - 10; policy drop;
    ct state established,related accept
    iif "lo" accept
    ip saddr 10.0.2.2 accept
    icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert } accept
    tcp dport 80 accept
    tcp dport 22 add @ssh4 { ip saddr limit rate over 4/minute burst 4 packets } goto refuse
    tcp dport 22 add @ssh6 { ip6 saddr limit rate over 4/minute burst 4 packets } goto refuse
    tcp dport 22 accept
    ip saddr 10.50.0.0/24 tcp dport 9100 accept
    goto refuse
  }
  chain forward { type filter hook forward priority filter - 10; policy drop;
    ct state established,related accept
    iifname { "docker0", "br-*" } accept
    ip saddr 10.60.0.0/24 ct original proto-dst 6379 ct status dnat accept
    goto refuse
  }
}
RULES
`;
const begin = async p => { await p.expect("start", ["start", "firewall", "--dir", p.dir], 0, /1 of 4: The wall with holes/); };
const audit = async p => { p.write("open.txt", HOLES); await p.expect("audit", ["check"], 0, /Seven holes.*2 of 4/); };

export async function right(p) {
  await begin(p);
  const { out } = await p.sh("python3 outside.py"), rows = Object.fromEntries(out.trim().split("\n").slice(1).map(line => [line.split(" ")[0], line.slice(42).trim().split(/\s+/)]));
  const seen = Object.entries(rows).flatMap(([from, row]) => [80, 22, 9100, 6379, 3000].filter((_, i) => row[i] === "open").map(port => `${from} ${port}`)), extra = seen.filter(line => !HOLES.includes(`${line}\n`));
  if (HOLES.trim().split("\n").some(line => !seen.includes(line)) || extra.length !== 14) failed(`firewall: outside.py shows something else\n${out}`);
  await audit(p);
  await p.expect("nothing done", ["check"], 1, /A stranger \(203\.0\.113\.9\) reaches the playlist \(6379\), and should not.*cannot fetch anything/);
  p.write("firewall.sh", tables({ ssh: OPEN, limit: "" }));
  await p.expect("rules", ["check"], 0, /3 of 4/);
  await p.expect("again", ["check"], 0, /4 of 4/);
  await p.expect("no limits", ["check"], 1, /A stranger opened 6 connections.*with IPv6 opened 6/);
  p.write("firewall.sh", tables({ limit: "" })); await p.expect("a flood in the log", ["check"], 1, /Not yet\. - Somebody sent 3000 packets/);
  p.write("firewall.sh", tables()); await p.expect("noise", ["check"], 0, /Level solved/);
  const left = (await p.sh("docker ps -a --format '{{.Names}}'; ip netns exec world ip addr | grep -c inet")).out; if (!/^playlist\n10\n$/.test(left)) failed(`firewall: the check left something behind\n${left}`);
}
export async function other(p) {
  await begin(p); await audit(p); p.write("firewall.sh", nft);
  await p.expect("rules with nft", ["check"], 0, /3 of 4/);
  await p.expect("again", ["check"], 0, /4 of 4/);
  await p.expect("noise", ["check"], 0, /Level solved/);
}
export async function wrong(p) {
  await begin(p);
  p.write("open.txt", "203.0.113.9 6379\n10.50.0.5 9100\n2001:db8::9 6379\n"); await p.expect("half a list", ["check"], 1, /6 connections that work.*allowed, says RULES\.md: 10\.50\.0\.5 9100.*did not work when the server started: 2001:db8::9 6379/);
  await audit(p);
  p.write("firewall.sh", tables({ docker: false })); await p.expect("only INPUT", ["check"], 1, /reaches the playlist/);
  p.write("firewall.sh", tables({ answers: false })); await p.expect("no answers", ["check"], 1, /The server itself cannot fetch anything/);
  p.write("firewall.sh", tables({ icmp: false })); await p.expect("no ICMPv6", ["check"], 1, /A stranger with IPv6 \(2001:db8::9\) does not reach the website/);
  p.write("firewall.sh", tables({ console: false, answers: false })); await p.expect("locked out", ["check"], 1, /console of the hosting company could not reach the server any more/);
  if (/over the VM's console/.test((await p.sh("echo here")).out)) failed("firewall: the check did not open the door again");
  p.write("firewall.sh", tables({ console: false })); await p.expect("locked out, but for answers", ["check"], 1, /console of the hosting company could not reach the server any more/);
  await p.sh("sh careful.sh </dev/null"); if (!/over the VM's console/.test((await p.sh("echo here")).out)) failed("firewall: careful.sh did not lock us out");
  await new Promise(done => setTimeout(done, 45e3)); if (!/open/.test((await p.sh("python3 outside.py 203.0.113.9 3000")).out)) failed("firewall: careful.sh did not open the door again");
}
export async function later(p) {
  await begin(p); await audit(p);
  const kare = tables({ ssh: OPEN }).replace("#!/bin/sh\n", "#!/bin/sh\niptables -F; iptables -X; iptables -t nat -F\n");
  p.write("firewall.sh", kare); await p.expect("rules, with Kåre's first lines", ["check"], 0, /3 of 4/);
  await p.expect("they delete Docker's", ["check"], 1, /We ran firewall\.sh again, twice.*The studio \(10\.60\.0\.5\) does not reach the playlist/);
  p.write("firewall.sh", tables({ ssh: OPEN }).replace("-s 10.60.0.0/24 -p tcp -m conntrack --ctorigdstport 6379", "-s 10.60.0.0/24 -d 172.17.0.2")); await p.expect("the address of today", ["check"], 1, /replaced the container playlist.*The studio/);
  p.write("firewall.sh", tables({ ssh: OPEN }).replace("DOCKER-USER -j DROP", "DOCKER-USER -p tcp -m conntrack --ctorigdstport 6379 -j DROP")); await p.expect("only that port", ["check"], 1, /container for photos/);
}
