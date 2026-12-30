// SPOILERS. The story, the hints and the checks of level full. Play it first.
const SITE = "http://localhost:8300", ORDERS = 412;
const STREETS = "Fossveien Hagenveien Moenveien Eideveien Strandveien Lundveien Vikveien".split(" ");
const order = i => JSON.stringify({ time: new Date(Date.UTC(2026, 2, 1, 7) + i * 2707e3).toISOString(), street: `${STREETS[i * 5 % 7]} ${1 + i * 13 % 97}` });
const orders = Array.from({ length: ORDERS }, (_, i) => order(i));
// A file has whole blocks of 4096 bytes. The last one must be full, or new orders would still fit into it.
const NOTE = "please ring twice, the dog is friendly, "; {
  const room = () => (4096 - (orders.join("\n").length + 1) % 4096) % 4096, note = text => orders[ORDERS - 1] = JSON.stringify({ ...JSON.parse(order(ORDERS - 1)), note: text });
  note(""); note(NOTE.repeat(Math.ceil(room() / NOTE.length)).slice(0, room()));
}

export async function before(vm) {
  await vm.mustExec("mkdir -p /srv/parcels && mount -t tmpfs -o size=24m disk /srv/parcels && cat > /srv/parcels/orders.log", { input: orders.join("\n") + "\n" });
  // Two weeks of somebody else's requests, until nothing fits any more
  const line = `2026-03-14T18:00:00.000Z request ${JSON.stringify({ method: "GET", url: "/", headers: { host: "www.nordlys.test", "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0" }, body: "", memory: { rss: 61865984 } })}`;
  await vm.exec(`yes '${line}' | head -c 40m > /srv/parcels/debug.log`);   // head ends when the disk is full, yes would not
}
export async function after(vm) {
  await vm.web([`${SITE}/`, `-d street=Holmveien+4 ${SITE}/order`, `-d street=Bakkeveien+31 ${SITE}/order`]);
}

// Orders something, and looks if all orders are there
async function ordering(vm) {
  const street = `Checkveien ${Math.floor(Math.random() * 1e9)}`, wrong = [];
  const [home, answer] = await vm.web([`${vm.patient} ${SITE}/`, `-d 'street=${street}' ${SITE}/order`]);
  const saved = (await vm.exec("cat /srv/parcels/orders.log")).out.split("\n"), there = new Set(saved);
  if (home.code !== "200") wrong.push("The website http://localhost:8300 does not answer as it should.");
  else if (answer.code !== "200" || !saved.some(line => line.includes(street))) wrong.push("A customer ordered something, and it was not saved.");
  const lost = orders.filter(line => !there.has(line)).length;
  if (lost) wrong.push(`${lost} earlier orders are gone from /srv/parcels/orders.log. Those people wait for us! If you have no copy: npx still-up reset`);
  return wrong;
}

export const goals = [
  {
    id: "orders", title: "Sorry, we could not save your order",
    message: `Saturday 14 March, 19:52. Your phone, and you had just sat down.

INGRID: We were on television! Everybody wants us to come for a parcel. But the website says "Sorry" to each of them. It worked all week!

JONAS: The website runs, I can see it. The orders are in /srv/parcels, that is a disk of its own. I made it small, because who would ever need more?`,
    expressions: { "INGRID: We were on television": "shocked" },
    goal: `Make the website take orders again. Try it at http://localhost:8300, or in the shell of the machine:
  wget -qO- --post-data 'street=Fossveien 59' http://localhost:8300/order

Do not lose any order that we have already.`,
    hints: [
      "The website writes down what goes wrong:  docker logs www",
      "df -h  shows each disk, and how full it is. du -ah /srv/parcels  shows what is on this one.",
      "Which of the files do we need, and which does nobody miss? Look into both before you decide:  head -n 3 FILE",
      "A file can be emptied and stay where it is:  > /srv/parcels/debug.log",
      "Did you remove the file with rm, and the disk is still full? The website still holds it open. The room comes back when the program lets go of it:  docker restart www",
    ],
    async check({ vm }) {
      const wrong = await ordering(vm);
      return wrong.length ? { wrong } : { right: `The order is saved, and all ${ORDERS} earlier ones are there.` };
    },
  },
  {
    id: "again", title: "Until next Saturday",
    message: `INGRID: They come in again! I love you.

JONAS: You emptied it? Good. How long will that last? They show the film again on Wednesday, with ten times as many people watching.`,
    expressions: { "INGRID: They come in": "happy" },
    goal: `The disk must not fill up again. Find out what writes so much, and stop it. The orders must still be saved.`,
    hints: [
      "Look at the disk, open the website a few times, and look again:  du -a /srv/parcels",
      "Who writes that file, and when does it not? Look at the beginning of www/server.mjs.",
      "www/settings.json has a switch for it. The program reads its settings only when it starts:  docker restart www",
    ],
    async check({ vm }) {
      const wrong = await ordering(vm), N = 300, size = async () => Number((await vm.exec("du -sk /srv/parcels")).out.split(/\s/)[0]);
      const before = await size();
      const [last] = await vm.web([`${SITE}/?[1-${N}]`]), more = await size() - before;
      if (last.code !== "200" && !wrong.length) wrong.push("The website did not answer all visitors.");
      if (more > 40) wrong.push(`${N} people looked at the website, and the disk has ${more} KB less room. On Wednesday there will be a hundred thousand.`);
      return wrong.length ? { wrong } : { right: `${N} people looked at the website, and the disk did not even notice.` };
    },
  },
];

export const end = `INGRID: 97 new orders tonight. We need a third van!

What happened: somebody had switched on a detailed log to look for a mistake, and nobody switched it off. It filled the disk that it shared with the orders, and then the orders had no room.

To take with you: df shows which disk is full, du shows what fills it. Look before you delete. A deleted file keeps its room as long as a program has it open. And logs need an end: a limit, a date, or a disk of their own.`;
export const endExpressions = { "INGRID: 97 new": "proud" };
