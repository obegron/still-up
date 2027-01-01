// SPOILERS. The story, the hints and the checks of level firewall. Play it first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const original = name => fs.readFileSync(fileURLToPath(new URL(`../files/${name}`, import.meta.url)), "utf8");
export const WHO = { "203.0.113.9": "a stranger", "10.50.0.5": "the office", "10.50.1.5": "the neighbours of the office", "10.60.0.5": "the studio", "10.60.1.5": "the neighbours of the studio", "2001:db8::9": "a stranger with IPv6" };
const PORTS = { 80: "the website", 22: "SSH", 9100: "the meter", 6379: "the playlist", 3000: "an old program that nobody remembers" };
export const allowed = (from, port) => port === 80 || port === 22 || (port === 9100 && from === "10.50.0.5") || (port === 6379 && from === "10.60.0.5");
// What the old firewall lets through, and should not. IPv6 to the playlist is closed only by accident
export const HOLES = ["203.0.113.9 6379", "10.50.0.5 6379", "10.50.1.5 9100", "10.50.1.5 6379", "10.60.1.5 6379", "2001:db8::9 9100", "2001:db8::9 3000"];

// A small internet: a network namespace with a cable to the server
const WORLD = `apk add --no-cache python3 || exit 1
ip netns add world; ip link add world type veth peer name eth0 netns world
ip addr add 198.51.100.1/24 dev world; ip addr add 2001:db8::1/64 dev world nodad; ip link set world up
ip netns exec world sh -c 'ip link set lo up; ip link set eth0 up; ip addr add 198.51.100.2/24 dev eth0; ip route add 172.16.0.0/12 via 198.51.100.1
for a in ${Object.keys(WHO).map(a => a.includes(":") ? "" : `${a}/32`).join(" ")}; do ip addr add $a dev eth0; done; ip addr add 2001:db8::9/64 dev eth0 nodad'
for n in 10.50.0.0/16 10.60.0.0/16 203.0.113.0/24; do ip route add $n via 198.51.100.2; done
ip netns exec world setsid python3 services.py 8000 </dev/null >/dev/null 2>&1 &
sleep 1`;
export const prepare = vm => vm.mustExec(WORLD);

// Our own copy of outside.py, as the player can have changed theirs. Each question is [from, port, server]
async function ask(vm, questions) {
  const { out, err } = await vm.exec(`f=$(mktemp); cat > $f; ip -6 neigh flush dev world; OUTSIDE=yes ip netns exec world python3 $f '${JSON.stringify(questions)}'; rm -f $f`, { input: original("outside.py") });
  try { return JSON.parse(out); } catch { throw new Error(`The small internet does not work: ${err || out}`); }
}
const until = async (vm, test) => (await vm.exec(`for i in $(seq 60); do ${test} && exit 0; sleep 0.5; done; exit 1`)).code === 0;
const PONG = "docker exec playlist redis-cli ping 2>/dev/null | grep -q PONG";
export const ready = async vm => (await until(vm, PONG)) && (await ask(vm, [["203.0.113.9", 80]]))[0];

// The server starts after a power cut: no rules at all, then firewall.sh, and then Docker. Gives what went wrong
async function run(vm, before = "true") {
  // Each run has a timer of its own, which opens the door again unless we have come through it
  const flag = `/run/still-up-${Math.random().toString(36).slice(2, 10)}`, timer = `setsid sh -c 'sleep 40; [ -e ${flag} ] || { nft flush ruleset; sh restart-docker.sh; touch ${flag}; }' </dev/null >/dev/null 2>&1 &`;
  const ran = await vm.exec(`${before}\n${timer}\nsh firewall.sh; echo "ended $?"`), first = ran.err.trim().split("\n").filter(line => !line.startsWith("tinydock")).at(-1);
  // Whoever is locked out still gets in with single commands, by another way that tinydock has. It says so, and then it is not the way of RULES.md
  const back = await vm.exec("true"), other = /over the VM's console/.test(back.err);
  if (other) await vm.exec(`nft flush ruleset; sh restart-docker.sh; touch ${flag}`);
  if (other || back.code || (await vm.exec(`touch ${flag}`)).code) {
    for (let i = 0; i < 25 && (await vm.exec(`[ -e ${flag} ]`)).code; i++) await new Promise(done => setTimeout(done, 3000));
    return ["We ran firewall.sh, and then the console of the hosting company could not reach the server any more. Nobody could. We took away all rules again, so that you can go on."];
  }
  const code = ran.out.match(/^ended (\d+)$/m)?.[1];
  return code === "0" ? [] : [`firewall.sh ended with the exit code ${code}.${first ? ` It said: ${first.slice(0, 200)}` : ""}`];
}
async function boot(vm) {
  if ((await vm.exec("[ -f firewall.sh ] && [ -f restart-docker.sh ]")).code) return ["The file firewall.sh or restart-docker.sh is missing."];
  if ((await vm.exec("pgrep -f 'services.py 80 22 9100 3000' >/dev/null && docker inspect playlist >/dev/null")).code) return ["The programs of the server do not run, or the container playlist is gone. `sh system.sh` starts all."];
  const wrong = await run(vm, "nft flush ruleset"); if (wrong.length) return wrong;
  const docker = await vm.exec("sh restart-docker.sh"); if (docker.code) return ["After firewall.sh, Docker did not start any more."];
  return await until(vm, PONG) ? [] : ["After firewall.sh and Docker, the container playlist did not come back."];
}

export function judge(questions, answers) {   // what is open and should not be, and the other way round
  return questions.flatMap(([from, port, server], i) => {
    const name = `${WHO[from][0].toUpperCase()}${WHO[from].slice(1)} (${from})`, may = !server && allowed(from, port);
    if (may === answers[i]) return [];
    if (server) return [`${name} reaches the playlist at the container's own address, ${server}.`];
    return [may ? `${name} does not reach ${PORTS[port]} (${port}), and should.` : `${name} reaches ${PORTS[port]} (${port}), and should not.`];
  });
}
const short = list => list.length > 6 ? [...list.slice(0, 5), `And ${list.length - 5} more like these.`] : list;

// Every line of RULES.md but the limit of SSH, with real connections. SSH only when asked for, as each try counts there
async function rules(vm, ssh) {
  const container = (await vm.exec("docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' playlist")).out.trim();
  const questions = Object.keys(WHO).flatMap(from => Object.keys(PORTS).map(Number).filter(port => ssh || port !== 22).map(port => [from, port]));
  if (container) questions.push(["203.0.113.9", 6379, container]);
  const answers = await ask(vm, questions), again = questions.map((q, i) => i).filter(i => allowed(...questions[i]) && !answers[i]);   // a slow computer gets a second try
  if (again.length) (await ask(vm, again.map(i => questions[i]))).forEach((answer, i) => answers[again[i]] = answer);
  const wrong = short(judge(questions, answers)), { out } = await vm.exec(`curl -s -m 8 http://198.51.100.2:8000 >/dev/null && echo four; curl -s -m 8 'http://[2001:db8::9]:8000' >/dev/null && echo six; docker exec playlist wget -T 8 -qO- http://198.51.100.2:8000 >/dev/null 2>&1 && echo container`);
  if (!out.includes("four")) wrong.push("The server itself cannot fetch anything from the internet. It sends the question, and never sees an answer.");
  else if (!out.includes("six")) wrong.push("The server itself cannot fetch anything from the internet with IPv6. With IPv4 it can.");
  if (!out.includes("container")) wrong.push("The container playlist cannot fetch anything from the internet.");
  return wrong;
}

const intro = "The computers of the small internet around this server are in outside.py:\n  python3 outside.py\n  python3 outside.py 203.0.113.9 6379";
export const goals = [
  {
    id: "audit", title: "The wall with holes",
    message: `Not Nordlys Parcels this time. Fjord Radio is a very small radio station: two rooms, a transmitter on a hill, and one server. Tuesday 16 March, 13:20.

SELMA: Our insurance has sent somebody to look at the server, from outside. The letter says: "Several services can be reached by persons who should not reach them." And then: "Please send us a list." They want a list from us! They could have told me.

KÅRE, on the phone: That cannot be. I wrote that firewall myself, before I retired. Every rule is in it. You can read it!

SELMA: I did. It looks fine to me. But last night, somebody put the same song into the playlist, two hundred times.`,
    expressions: { "SELMA: Our insurance": "frustrated", "K\u00c5RE, on the phone": "frustrated" },
    goal: `RULES.md says who may connect to what. Look from outside at what is really open, and write each connection that works but should not into the file open.txt. One on each line, first the address and then the port:
  203.0.113.9 80

${intro}

Change nothing yet, and do not run firewall.sh now: that would change what you see. Why that is so is a part of the puzzle.`,
    hints: [
      "python3 outside.py  shows the whole table. Go through it with RULES.md beside it. For each \"open\" ask: is that computer in the list for this port?",
      "10.50.0.0/24 are the addresses from 10.50.0.0 to 10.50.0.255. So 10.50.1.5 is not one of them.",
      "Seven are too many: the playlist is open for four who should not have it, the meter for one with IPv4 and one with IPv6, and there is one more port that nobody talks about.",
    ],
    check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "open.txt"), "utf8"); } catch { return { wrong: ["There is no file open.txt yet."] }; }
      const lines = text.split("\n").map(line => line.trim().toLowerCase().split(/[\s,;]+/).slice(0, 2).join(" ")).filter(line => line && !line.startsWith("#"));
      const odd = lines.find(line => !/^[0-9a-f.:]+ \d+$/.test(line)); if (odd) return { wrong: [`In open.txt, this line is no address with a port: ${odd.slice(0, 60)}`] };
      const found = new Set(lines), missing = HOLES.filter(hole => !found.has(hole)).length, may = [...found].filter(line => { const [from, port] = line.split(" "); return WHO[from] && allowed(from, Number(port)); }), other = [...found].filter(line => !HOLES.includes(line) && !may.includes(line));
      const wrong = [...missing ? [`${missing} connections that work, and should not, are not in your list.`] : [], ...may.length ? [`This one is allowed, says RULES.md: ${may[0]}`] : [], ...other.length ? [`This one did not work when the server started: ${other[0]}`] : []];
      return wrong.length ? { wrong } : { right: "Seven holes. The insurance gets its list, and Kåre has become very quiet." };
    },
  },
  {
    id: "rules", title: "What Kåre has written, and what he has meant",
    message: `KÅRE: I do not understand it. The rule for the playlist is there. I am looking at it! Only the studio, and then DROP for everybody else.

SELMA: And something else is strange. The server has not been able to fetch the weather for months. And once I ran your firewall.sh, because it says that one can run it at any time. Then the studio could not play a single song, until we started the whole machine again.

KÅRE: At any time, yes. I wrote that before you had those containers.`,
    expressions: { "SELMA: And something": "worried", "K\u00c5RE: I do not": "worried", "K\u00c5RE: At any": "proud" },
    goal: `Repair firewall.sh, so that every line of RULES.md is true. The limit for SSH is for later, it only has to be open. Everything is allowed: iptables, ip6tables or nft.

We will start the server as after a power cut: there are no rules, then comes firewall.sh, and then Docker, which writes its own rules. Then we look from outside, with IPv4 and IPv6, and from inside.

You are far away from this server, as in real life. If you lock yourself out, your shell is gone, and only single commands still get in, slowly, with  npx still-up run "COMMAND" . So use this one, which takes the new rules away again if you do not answer:
  sh careful.sh
And after that, Docker needs to write its rules again:  sh restart-docker.sh`,
    hints: [
      "Four things are wrong. One is a number. One is an answer that nobody lets in. One is a whole second internet. And one is a door that is not in the wall at all, but beside it.",
      "The chain INPUT is for packets to the server itself. A packet for a container only passes through: Docker sends it on, and it goes through FORWARD. There, Docker lets everybody in to a published port. Its place for your own rules, before all others, is the chain DOCKER-USER.",
      "Whoever asks must also hear the answer:  iptables -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT  The same goes for DOCKER-USER. And iptables only knows IPv4: ip6tables has rules of its own, with nothing in them. IPv6 also needs its ICMPv6, or nobody finds the server:  ip6tables -A INPUT -p ipv6-icmp -j ACCEPT",
      "iptables -F  and  -X  without a name delete all rules, also those of Docker. Only empty what is yours:  iptables -F INPUT  At the start of the server, DOCKER-USER does not exist yet, but you can make it:  iptables -N DOCKER-USER 2>/dev/null; iptables -F DOCKER-USER  Docker will use it.",
      "For the containers:  iptables -A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN;  iptables -A DOCKER-USER -i docker0 -j RETURN;  iptables -A DOCKER-USER -s 10.60.0.0/24 -p tcp -m conntrack --ctorigdstport 6379 -j RETURN;  iptables -A DOCKER-USER -j DROP  RETURN means: go on with the rules of Docker.",
    ],
    async check({ vm }) {
      const wrong = await boot(vm); if (wrong.length) return { wrong };
      const bad = await rules(vm, true);
      return bad.length ? { wrong: bad } : { right: "We came from six addresses, with IPv4 and IPv6. Every door that should be open is open, and every other one is closed. And the server has fetched the weather: rain." };
    },
  },
  {
    id: "again", title: "At any time",
    message: `SELMA: "Can be run at any time." Is that true now? I would like to be able to do that, without anybody in the studio shouting.

KÅRE: And containers come and go, I have read. Next week you want one for the listeners' photos. Does somebody have to change the firewall each time?

SELMA: Only if somebody outside should see it. I hope.`,
    expressions: { "SELMA: \"Can be": "worried", "SELMA: Only if": "worried", "K\u00c5RE: And containers": "worried" },
    goal: `Your firewall must also hold, and nothing may stop working, when

- firewall.sh is run again, while everything runs, without starting Docker again after it
- the container playlist is replaced, and gets another address
- somebody starts a new container with a published port. It must start, and nobody outside reaches it.`,
    hints: [
      "Run  sh careful.sh  twice, and then  python3 outside.py  Does the studio still reach the playlist? If not, compare  iptables -S  and  iptables -t nat -S  before and after. What is gone?",
      "Whatever firewall.sh empties, it must also fill again. Docker writes its own rules only when it starts, or when a container starts. So leave all its chains alone, but DOCKER-USER.",
      "Look for addresses such as 172.17.0.2 in your rules. The container has that one only today. What stays is the port at which people knock: with iptables,  -m conntrack --ctorigdstport 6379",
      "For the unknown container, the end of DOCKER-USER matters: what is not allowed there must be dropped, and not only port 6379.",
    ],
    async check({ vm }) {
      const wrong = await boot(vm); if (wrong.length) return { wrong };
      const step = async (what, bad) => { if (bad.length) wrong.push(what, ...bad); return !wrong.length; };
      if (!await step("Just after the start of the server:", await rules(vm, false))) return { wrong };
      if (!await step("We ran firewall.sh again, twice:", [...await run(vm), ...await run(vm)])) return { wrong };
      if (!await step("We ran firewall.sh again, twice, while everything was running. After that:", await rules(vm, false))) return { wrong };
      const old = "still-up-old", photos = "still-up-photos";
      try {
        // Somebody else gets the address that the playlist had
        const started = await vm.exec(`docker rename playlist ${old} && docker stop -t 2 ${old} && docker run -d --name ${photos} -p 3001:6379 redis:8-alpine && docker run -d --name playlist --restart unless-stopped -p 6379:6379 redis:8-alpine`);
        if (started.code) return { wrong: [`A new container with a published port does not start any more. Docker says: ${started.err.trim().split("\n").at(-1).slice(-250)}`] };
        await until(vm, PONG);
        if (!await step("We replaced the container playlist. After that:", await rules(vm, false))) return { wrong };
        await until(vm, `docker exec ${photos} redis-cli ping 2>/dev/null | grep -q PONG`);
        const [stranger, six, neighbour] = await ask(vm, [["203.0.113.9", 3001], ["2001:db8::9", 3001], ["10.60.0.5", 3001]]);
        if (stranger || six || neighbour) wrong.push("Somebody started a container for photos, with the port 3001 published. Strangers could reach it at once, and nobody had asked the firewall.");
      } finally { await vm.exec(`docker rm -f ${photos}; if docker inspect ${old} >/dev/null 2>&1; then docker rm -f playlist; docker rename ${old} playlist; docker start playlist; fi`); }
      return wrong.length ? { wrong } : { right: "We ran it twice more, replaced the playlist, and started a container for photos. The studio heard no silence, and strangers heard nothing at all." };
    },
  },
  {
    id: "noise", title: "Somebody is trying all passwords",
    message: `SELMA: The insurance is happy. They have only one more question: "How do you notice that somebody is trying to get in?"

KÅRE: That is in there! It writes a line for each packet that it drops.

SELMA: For each? In January the disk was full. Of lines.

KÅRE: ... And at SSH, nobody can try more than four times in a minute. I was proud of that one.

SELMA: Somebody tried nine thousand passwords last night.`,
    expressions: { "SELMA: The insurance": "happy", "SELMA: Somebody tried": "shocked", "K\u00c5RE: That is": "frustrated", "K\u00c5RE: ... And": "worried" },
    goal: `Two more things in firewall.sh:

- One address may open at most 4 connections to SSH (port 22) in a minute, with IPv4 and with IPv6. The fifth gets no answer. A minute later, it may try again. Others must not notice any of this.
- Dropped packets are written to the log of the kernel (dmesg), with their address and port, also those for the containers. But a flood of packets must not flood the log: 10 to 60 lines in a minute are good.

To try it:  python3 outside.py 203.0.113.9 22 6  is one stranger, six times.`,
    hints: [
      "The first rule that fits decides, and the ones after it are never asked. Which rule for port 22 comes first in Kåre's firewall?",
      "First look whether the address was here four times already, and drop it. Only then remember it, and let it in. Do it for new connections only, and once more with ip6tables.",
      "iptables -A INPUT -p tcp --dport 22 -m recent --name ssh --rcheck --seconds 60 --hitcount 4 -j DROP  and then  iptables -A INPUT -p tcp --dport 22 -m recent --name ssh --set -j ACCEPT  The rule for ESTABLISHED stands before both.",
      "A limit for the log:  iptables -A INPUT -m limit --limit 20/min --limit-burst 20 -j LOG --log-prefix \"dropped: \"  It stands at the end of INPUT. The same one stands in DOCKER-USER, just before its DROP, and at the end for ip6tables.",
    ],
    async check({ vm }) {
      const wrong = await boot(vm); if (wrong.length) return { wrong };
      // Addresses that were never here, so that an earlier check does not count
      const n = 20 + Math.floor(Math.random() * 230), four = `203.0.113.${n}`, six = `2001:db8::${n.toString(16)}:${Math.floor(Math.random() * 60000).toString(16)}`;
      const logged = async text => Number((await vm.exec(`dmesg | grep -cE '${text}'`)).out.trim());
      await vm.exec(`ip netns exec world sh -c 'ip addr add ${four}/32 dev eth0; ip addr add ${six}/64 dev eth0 nodad'`);
      try {
        await vm.exec("dmesg -c >/dev/null"); await ask(vm, [["10.50.1.5", 9100], [four, 6379]]); await vm.exec("sleep 1");
        const server = await logged("SRC=10\\.50\\.1\\.5 .*DPT=9100"), container = await logged(`SRC=${four.replaceAll(".", "\\.")} .*DPT=6379`);
        if (!server) wrong.push("The neighbours of the office knocked at port 9100, and were turned away. The log of the kernel says nothing about it.");
        if (!container) wrong.push("A stranger knocked at the playlist, and was turned away. The log of the kernel says nothing about it.");
        // One after the other, as somebody does who tries passwords
        const tries = async from => (await vm.exec(`f=$(mktemp); cat > $f; ip netns exec world env OUTSIDE=yes python3 $f ${from} 22 6; rm -f $f`, { input: original("outside.py") })).out.trim().split("\n").map(line => line === "open");
        const [a, b] = await Promise.all([tries(four), tries(six)]), open = list => list.filter(Boolean).length;
        for (const [who, list] of [["A stranger", a], ["A stranger with IPv6", b]]) {
          if (open(list) > 4) wrong.push(`${who} opened ${open(list)} connections to SSH, one after the other within a few seconds.`);
          else if (open(list) < 4) wrong.push(`${who} came to SSH for the first time today, and only ${open(list)} connections were possible. Four are allowed.`);
        }
        if (wrong.length) return { wrong };
        if ((await ask(vm, [["10.50.0.5", 22], ["2001:db8::9", 22]])).includes(false)) wrong.push("While one stranger was turned away at SSH, others could not get in either.");
        await vm.exec("dmesg -c >/dev/null");
        await vm.exec(`ip netns exec world python3 -c 'import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(("${four}", 0)); [s.sendto(b"x", ("198.51.100.1", 5000)) for _ in range(3000)]'; sleep 1`);
        const lines = await logged("SRC="); if (lines > 100) wrong.push(`Somebody sent 3000 packets within a second or two, and the log got ${lines === 1 ? "one line" : `at least ${lines} lines`} of it.`);
        await vm.exec("sleep 62");
        if ((await ask(vm, [[four, 22], [six, 22]])).includes(false)) wrong.push("A minute later, the stranger still could not connect to SSH. Selma sometimes mistypes her password, too.");
      } finally { await vm.exec(`ip netns exec world sh -c 'ip addr del ${four}/32 dev eth0; ip addr del ${six}/64 dev eth0'`); }
      return wrong.length ? { wrong } : { right: "Four tries, and then silence, for a minute. The log knows who knocked, and 3000 packets did not make it any longer than it has to be." };
    },
  },
];

export const end = `KÅRE: I have read your firewall, twice. Every rule in mine was right, you know. It just was not true.

SELMA: Tonight at eight: two hundred different songs.

What happened: the rule for the playlist stood in INPUT, where no packet for a container ever comes by. Docker sends them on, and its own rules let everybody in. The rules for IPv6 did not exist at all, one network was 256 times too big, and the limit for SSH stood behind the rule that had already said yes. No answer to the server's own questions was let in. And running the script again deleted the rules of Docker, so the playlist was closed for all until the next start, and then open for all.

To take with you: a firewall is what it does, and not what it says. Look from outside, from an allowed address and from one that is not, with IPv4 and with IPv6. Look again after Docker has started, and after a container was replaced. Publish a port only where it is needed:  -p 127.0.0.1:6379:6379  is reached by the server alone. And before you change the wall around a computer that is far away, make sure that somebody opens it again if you do not come back.`;
export const endExpressions = { "SELMA: Tonight": "proud", "K\u00c5RE: I have read": "worried" };
