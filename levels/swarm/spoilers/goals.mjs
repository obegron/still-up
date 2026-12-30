// SPOILERS. The story, the hints and the checks of level swarm. Play it first.
import fs from "node:fs";
import path from "node:path";

const SHORES = { 1: "Nes", 2: "Hamre" }, BOTH = [1, 2], sleep = ms => new Promise(done => setTimeout(done, ms));
// The radio link of the harbour, which carries no packet of more than 1400 bytes, and does not tell
const RADIO = "nft delete table inet radio 2>/dev/null; nft -f - <<'END'\ntable inet radio {\n  chain out { type filter hook output priority 0; udp dport 4789 meta length > 1400 counter drop; }\n}\nEND\n";
const radio = vm => Promise.all(BOTH.map(on => vm.mustExec(RADIO, { on })));

const PAGES = {
  front: { url: "http://127.0.0.1:8080/", name: "the page with the free seats", good: r => /"08:00":41\b/.test(r.end) },
  timetable: { url: "http://127.0.0.1:8080/timetable", name: "the timetable", good: r => r.size > 30000 && /end of the timetable\s*$/.test(r.end) },
  captain: { url: "http://127.0.0.1:8081/", name: "the captain's page (port 8081)", good: r => /"08:00":41\b/.test(r.end) },
};
// What people on one shore get, asked several times
async function ask(vm, on, page, times = 1) {
  const file = `/tmp/still-up-${page}`;
  const { out } = await vm.exec(`for i in $(seq ${times}); do rm -f ${file}; curl -s -m 20 -o ${file} -w '%{http_code} %{exitcode} %{size_download} ' ${PAGES[page].url}; tail -c 150 ${file} 2>/dev/null | tr '\\n' ' '; echo; done; rm -f ${file}`, { on });
  return out.trim().split("\n").map(line => {
    const [, code = "000", exit = "", size = 0, end = ""] = /^(\d+) (\d+) (\d+) (.*)$/.exec(line.trimEnd() + " ") ?? [], r = { code, size: Number(size), end, waited: exit === "28" };
    r.what = r.waited ? "no whole answer in 20 seconds" : code === "000" ? "no connection" : code !== "200" ? "an error" : PAGES[page].good(r) ? "" : "only a part of it, or something else";
    return r;
  });
}
const tell = (on, page, list) => { const bad = list.filter(r => r.what); return bad.length ? [`${SHORES[on]}: somebody wanted ${PAGES[page].name}, and got ${bad[0].what}${list.length > 1 ? ` (${bad.length} of ${list.length} times)` : ""}.`] : []; };
async function look(vm, pages, times, shores = BOTH) {
  const all = await Promise.all(shores.flatMap(on => pages.map(async page => tell(on, page, await ask(vm, on, page, times)))));
  return all.flat();
}
// Until all is well, and then it must stay so
async function well(vm, pages, seconds, shores = BOTH) {
  const end = Date.now() + seconds * 1e3; let wrong;
  while ((wrong = await look(vm, pages, 1, shores)).length && Date.now() < end) await sleep(2000);
  return wrong.length ? wrong : look(vm, pages, 8, shores);
}
// The same, while the swarm still tidies up after a machine has come back: until all is well eight times
async function again(vm, pages, seconds) {
  await vm.exec("for i in $(seq 60); do [ $(docker node ls --format '{{.Status}}' | grep -c Ready) = 2 ] && exit 0; sleep 1; done"); await sleep(5000); await settled(vm);
  const end = Date.now() + seconds * 1e3; let wrong;
  do wrong = await well(vm, pages, 10); while (wrong.length && Date.now() < end && !await sleep(3000));
  return wrong;
}
// Until the swarm has done what it was told
const settled = vm => vm.exec(`for i in $(seq 120); do
  s=$(docker stack services -q ferry); [ -n "$s" ] && ! docker service inspect -f '{{if .UpdateStatus}}{{.UpdateStatus.State}}{{end}}' $s | grep -q updating && ! docker stack services --format '{{.Replicas}}' ferry | awk '{ split($1, n, "/"); if (n[1] != n[2]) print }' | grep -q . && exit 0
  sleep 1; done; exit 1`);

export const before = radio;
export async function ready(vm) {
  await settled(vm);
  for (let i = 0; i < 40; i++) {
    const [front, hamre] = await Promise.all([Promise.all(BOTH.map(on => ask(vm, on, "front"))), ask(vm, 2, "timetable")]);
    if (front.every(([r]) => r.code === "502" && /seats: connect/.test(r.end)) && !hamre[0].what) return true;
    await sleep(1500);
  }
  return false;
}

const SERVICES = ["page", "bookings", "seats", "timetable", "directory"];
export function found(text) {
  if (text === undefined) return ["There is no file found.txt yet."];
  const lines = text.toLowerCase().split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  if (lines.length !== 1) return ["found.txt should have one line."];
  const [, who, whom, net] = /^(\w+) asks (\w+) at an address of (?:the )?(?:network )?([\w-]+)\.?$/.exec(lines[0]) ?? [];
  if (!who) return [`found.txt: we do not understand "${lines[0].slice(0, 80)}".`];
  const unknown = [who, whom].find(name => !SERVICES.includes(name)); if (unknown) return [`There is no service ${unknown}.`];
  const wrong = [];
  if (who !== "bookings" || whom !== "seats") wrong.push(`When ${who} asks ${whom}, it gets an answer, or it never asks. The free seats are missing for another reason.`);
  else if (net !== "ingress") wrong.push(`bookings asks seats, that is right. But the address is not one of the network ${net}.`);
  return wrong;
}

async function front(vm) {
  await settled(vm); await radio(vm);
  let wrong = await well(vm, ["front", "captain"], 25); if (wrong.length) return wrong;
  // Everything gets a new container, and with it another address. What the others need comes last, so that it does not depend on luck
  const restart = "timeout 200 docker service update --quiet --detach=false --force $s >/dev/null 2>&1 &", names = "docker stack services --format '{{.Name}}' ferry", OURS = "'^ferry_(page|bookings|seats|timetable)$'";
  await vm.exec(`for s in $(${names} | grep -E ${OURS}); do ${restart} done; wait; sleep 5; for s in $(${names} | grep -vE ${OURS}); do ${restart} done; wait`); await settled(vm);
  wrong = await well(vm, ["front", "captain"], 60);
  return wrong.map(text => `All was well, until we started every service again. Then: ${text}`);
}
async function timetable(vm) {
  await settled(vm); await radio(vm);
  return well(vm, ["timetable", "front"], 25);
}
async function alone(vm) {
  await settled(vm); await radio(vm);
  const all = Object.keys(PAGES);
  for (const gone of [2, 1]) {
    const here = 3 - gone, story = `The machine in ${SHORES[gone]} was gone.`;
    const start = gone === 2 ? await well(vm, all, 25) : await again(vm, all, 120); if (start.length) return start.map(text => gone === 2 ? text : `The machine in Hamre was gone for a while, and has come back. Two minutes later: ${text}`);
    let wrong = []; await vm.freeze(gone);
    try {
      // At first, an error is all right. To wait for ever is not
      const first = await Promise.all(all.map(async page => [page, await ask(vm, here, page, 6)]));
      for (const [page, list] of first) if (list.some(r => r.waited)) wrong.push(`${story} In ${SHORES[here]}, somebody wanted ${PAGES[page].name}, and after 20 seconds had neither an answer nor an error.`);
      if (!wrong.length) { await sleep(20000); wrong = (await well(vm, all, 90, [here])).map(text => `${story} A minute later and more, in ${text}`); }
    } finally { await vm.thaw(gone); }
    if (wrong.length) return wrong;
  }
  const end = await again(vm, all, 120); return end.map(text => `The machine in Nes was gone for a while, and has come back. Two minutes later: ${text}`);
}

export const goals = [
  {
    id: "found", title: "No seats",
    message: `Friday, 07:40. The ferry company of the fjord. There is a machine in Nes, and one on the other shore, in Hamre.

IDA: The website does not say how many seats are free. Since Tuesday. On both shores.

YOU: What was on Tuesday?

IDA: Nothing! The captain wanted to see on the bridge how many are coming. That works. The captain is very happy.

YOU: So the captain sees the free seats, and nobody else does?

IDA: If you say it like that...`,
    expressions: { "IDA: Nothing!": "frustrated", "IDA: If you say": "worried" },
    goal: `There are two machines, which are one Docker swarm. Your folder is in both. Open the one in Nes with  npx still-up shell , and the one in Hamre with  npx still-up shell 2.  The swarm takes orders in Nes: docker service ls, docker service ps ferry_seats, docker service logs ferry_page.

On each shore, people ask their own machine: curl http://127.0.0.1:8080. The captain asks port 8081. The program is ferry/ferry.mjs, and stack.yml says what runs where.

One service asks another one at an address where it can never reach it. Which one, whom, and to which Docker network does that address belong? Write it as one line into the file found.txt. For example:
  page asks directory at an address of the network docker_gwbridge`,
    hints: [
      "Read what the website says:  curl http://127.0.0.1:8080  The names stand in the order in which the services have asked each other, and at the end is the address.",
      "A container can be in several networks, with an address in each. On the machine in Hamre:  docker ps , and then  docker exec CONTAINER ip addr  for the seats.",
      "docker network ls  shows the networks, and  docker network inspect NAME  the addresses that each has (\"Subnet\"). Which one has the address from the error? And is the service that asks in that network, too?",
    ],
    async check({ dir }) {
      let text; try { text = fs.readFileSync(path.join(dir, "found.txt"), "utf8"); } catch { /* not there */ }
      const wrong = found(text);
      return wrong.length ? { wrong } : { right: "The seats have two doors since Tuesday, one for the captain and one for the house. And they tell everybody in the house to use the captain's." };
    },
  },
  {
    id: "front", title: "Room for forty-one",
    message: `IDA: So we take the captain's page away again?

YOU: Would you like to tell the captain?

IDA: No.

YOU: Then we repair it.`,
    expressions: { "IDA: So we take": "worried" },
    goal: `Everybody on both shores must see the free seats again, at port 8080, and the captain must keep port 8081, on both shores.

It must stay so when a service starts again. A new container has a new address. We will start every service again, and then look.

You may change ferry/ferry.mjs and stack.yml as you like. Bring it out with  sh system.sh  in Nes. The stack is still called ferry.`,
    hints: [
      "ownAddress() takes the first address in the order of the alphabet. That was right as long as there was only one.",
      "Must a service know its own address at all? In a network of a swarm, Docker answers when somebody asks for the name of a service:  docker exec CONTAINER getent hosts seats",
      "The directory keeps what it knows in its memory, and each service tells it only once, when it starts. What does it know after it has started again itself?",
      "The shortest repair makes the program shorter: call() asks  seats  instead of an address, and the directory and ownAddress() can go, from ferry.mjs and from stack.yml.",
    ],
    async check({ vm }) {
      const wrong = await front(vm);
      return wrong.length ? { wrong } : { right: "Forty-one seats at eight o'clock, on both shores and on the bridge. The captain has noticed nothing." };
    },
  },
  {
    id: "timetable", title: "It depends on the shore",
    message: `IDA: Thank you! Then only the timetable is left.

YOU: Which timetable?

IDA: The summer. People in Nes say that it never comes. But I live in Hamre, and there it comes at once. I have told them that it is their computers.

YOU: Since when?

IDA: Since we have a timetable for the whole summer. The one for the week was fine.`,
    expressions: { "IDA: Thank you": "happy" },
    goal: `The timetable must come on both shores, all of it:  curl http://127.0.0.1:8080/timetable

The two machines talk over a radio link, which belongs to the harbour. We cannot change it, and the harbour says that it works: "You can see the free seats, can't you?" Please leave it as it is, also the rule for it in the machines.`,
    hints: [
      "Where does the timetable run, and where do the free seats? Both cross the fjord. What is different about the two answers?",
      "Try it with answers of other sizes. In Nes, ask with  curl -m 5  for something small and something large that comes from Hamre. Up to which size does it work?",
      "Look at the timetable while somebody in Nes waits. In Hamre:  nsenter -t $(docker inspect -f '{{.State.Pid}}' CONTAINER) -n ss -tn  shows its connections. Send-Q is what it has sent and nobody has confirmed. With  tcpdump -ni any tcp port 8000  in place of  ss -tn , you see it send the same again and again.",
      "A network has a size for its largest packet, the MTU. For the radio link it is 1400 bytes, with everything around it. Docker does not know that, and believes in the usual 1500. Who sends more gets no error here, and nobody tells them.",
      "In stack.yml, at the network:  driver_opts: { com.docker.network.driver.mtu: \"1400\" }  Docker itself leaves room for what it wraps around each packet. A network that exists cannot be changed: give it a new name, or remove the stack first (docker stack rm ferry).",
    ],
    async check({ vm }) {
      const wrong = await timetable(vm);
      return wrong.length ? { wrong } : { right: "1200 boats, on both shores. Ida has said sorry to the people in Nes. More or less." };
    },
  },
  {
    id: "alone", title: "Fog",
    message: `The radio of the harbour, 11:20.

HARBOUR: Fog on the fjord. And in Hamre, the power is gone. It can take an hour.

IDA: That's all right, we have two machines.

YOU: What is in Hamre?

IDA: The seats. And the timetable.

YOU: And in Nes?

IDA: The one that knows where everything is.`,
    expressions: { "IDA: That's all": "proud" },
    goal: `Each shore must get on alone. We take the machine in Hamre away without a warning, and look in Nes. Then it comes back, and we take away the one in Nes, and look in Hamre.

- Whoever asks gets an answer within ten seconds. In the first minute, it may be an error. Nobody waits for ever.
- After that, everything works on the shore that is left: the free seats, the timetable, and the captain's page.
- When the other machine is back, everything works on both.`,
    hints: [
      "What runs where?  docker stack ps ferry --filter desired-state=running  Everything that people need must be on both shores.",
      "replicas: 2  means two, and not one on each shore. When Hamre goes, the swarm starts both in Nes, and leaves them there when Hamre is back. Then Nes goes. What means one on each machine?",
      "A machine that is suddenly gone does not say no. It says nothing. How long does ask() in ferry.mjs wait for an answer?",
      "In stack.yml:  deploy: { mode: global }  for each service, and no constraints. Docker cannot change the mode of a service that runs, so first  docker stack rm ferry , wait until  docker network ls  does not show its network any more, and bring it out again.",
      "In ask(): a time limit for the connection and one for the whole answer, for example with  signal: AbortSignal.timeout(3000)  in the options of http.request. And one that gets no connection may try once more: the next one is perhaps on this shore.",
    ],
    async check({ vm }) {
      const wrong = await alone(vm);
      return wrong.length ? { wrong } : { right: "Hamre was dark, and Nes went on. Then Nes was dark, and Hamre went on. In the fog, nobody has seen the difference." };
    },
  },
];

export const end = `Friday, 13:00. The fog is gone, and the ferry comes in.

CAPTAIN: Forty-one! It says so here, and there are forty-one. A good machine.

IDA: It was never broken for you.

What happened: on Tuesday, the seats got a door to the outside, and with it a second address, in a network where only doors are. The program took the first address that it found, and told everybody in the house. By hand, everything worked, as you ask by name, and the program did not.

The timetable had another fault, much older. The radio link carries packets of 1400 bytes and throws away larger ones without a word. The free seats fit into one small packet. The summer does not. So the connection was there, the question arrived, and the answer never did.

To take with you: a machine can have many addresses, and which one is right depends on who asks. Let the network say where things are, and do not write it down yourself. If small answers come and large ones do not, think of the size of the packets. Two of everything does not mean one in each place. And give every question a time limit, as whoever is gone does not say goodbye.`;
export const endExpressions = { "IDA: It was never": "frustrated" };
