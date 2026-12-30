// SPOILERS. The story, the hints and the checks of level update. Play it first.
const SITE = "http://localhost:8300";
const has = (answer, text) => answer.code === "200" && answer.body.includes(text);

export async function before(vm) {
  await vm.mustExec("for v in 1.0 1.1; do docker build -q -t parcels:$v releases/$v || exit 1; done");
}
export async function after(vm) {
  await vm.web([`${SITE}/`, `${SITE}/track?number=NP2210`]);
  await vm.clock("2026-04-24 16:55");
}

async function site(vm) {
  const [home, track, price] = await vm.web([`${vm.patient} ${SITE}/`, `${SITE}/track?number=NP2210`, `'${SITE}/price?kilos=2.5'`]), wrong = [];
  if (!has(home, "Nordlys Parcels")) wrong.push(`Customers do not see the website. The answer is ${home.code === "000" ? "nothing at all" : home.code}.`);
  else if (!has(track, "Parcel NP2210")) wrong.push("Customers cannot find their parcels.");
  return { wrong, version: /version (\d+\.\d+)/.exec(home.body)?.[1], price: has(price, "85 kroner") };
}

export const goals = [
  {
    id: "back", title: "It worked on my laptop",
    message: `Friday 24 April, 16:55. Nordlys Parcels has nine people now, and its first developer.

MAJA, developer: Hi! Version 1.1 is out, with prices. I started it a minute ago, it worked fine on my laptop. My train leaves now, have a nice weekend!

INGRID: The website is broken. All of it. Friday evening is when people send parcels!`,
    expressions: { "INGRID: The website is broken": "frustrated", "MAJA, developer: Hi": "proud" },
    goal: `Customers must be able to use http://localhost:8300 again, and quickly. It does not matter with which version. You can find out later what is wrong.

system.sh shows how everything is started. You can change it with your own editor, or with vi in the machine.`,
    hints: [
      "What was different ten minutes ago? docker images  shows which versions of our program are there.",
      "system.sh says which version runs. After a change, this replaces only our program:  sh system.sh app",
      "Put VERSION=1.0 into system.sh, and then:  sh system.sh app",
    ],
    async check({ vm }) {
      const { wrong, version } = await site(vm);
      if (wrong.length) return { wrong };
      return { right: version === "1.0" ? "Customers are back, with version 1.0. That is what old versions are for." : `Customers are back, even with version ${version}.` };
    },
  },
  {
    id: "forward", title: "But we promised prices",
    message: `INGRID: Everything works again, thank you. One thing, though: the advertisement in tomorrow's newspaper says "See the price at once!" We need the new version. Tonight.

MAJA, from the train: I have really tested it! It starts, it says that it is ready, and there is no error. Look yourself. It must be something on your side.`,
    expressions: { "INGRID: Everything works": "happy", "MAJA, from the train": "frustrated" },
    goal: `Bring version 1.1 to the customers, and make it work: the website, the parcel search and the new prices.`,
    hints: [
      "Start version 1.1 again and ask both programs what they think:  docker logs app  and  docker logs edge  One is happy, the other is not.",
      "edge says exactly where it wanted to go, with an address and a port, and what happened there. app says where it is.",
      "releases/1.1/CHANGES.md says that something is a setting now. Which one, and who set it? Look at the beginning of releases/1.1/server.mjs too.",
      "The two must agree on one port. Either tell app:  docker run ... -e PORT=3000 ...  in system.sh. Or tell edge, in edge/default.conf. Then replace the one that you changed:  sh system.sh app  or  sh system.sh edge",
    ],
    async check({ vm }) {
      const { wrong, version, price } = await site(vm);
      if (!wrong.length && version !== "1.1") wrong.push(`Customers see version ${version ?? "?"}, and not 1.1.`);
      else if (!wrong.length && !price) wrong.push("The prices do not work.");
      return wrong.length ? { wrong } : { right: "Version 1.1 is there, with prices. 2.5 kg cost 85 kroner." };
    },
  },
];

export const end = `MAJA: Oh. On my laptop I open the port that it prints. I never had anything in front of it. Next time I start it the way you do, before I start it for everybody. And not on a Friday.

What happened: version 1.0 always used port 3000, and nginx knew that. In 1.1 the port became a setting with another default. Each program was right by itself, but they no longer met.

To take with you: first bring the customers back, then look for the cause. "502 Bad Gateway" comes from the program in front and means: I am fine, but the one behind me does not answer. Its log says where it looked. And a new default is a change for everybody who relied on the old one.`;
