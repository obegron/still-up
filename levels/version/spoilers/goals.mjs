// SPOILERS. The story, the hints and the checks of level version. Play it first.
const IMAGE = "vekt/scale", PORTS = { oslo: 8301, bergen: 8302 }, KILOS = [0.4, 1, 2, 4.2, 5, 7.5, 10, 19.9];
export const price = kilos => 49 + 8 * Math.ceil(kilos);

// The program of the scales, in several versions. They differ in what they ask for a parcel
const program = sum => `import http from "node:http";
const price = kilos => ${sum};
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), kilos = Number(url.searchParams.get("kilos") ?? 5);
  if (url.pathname !== "/" || !(kilos > 0)) return res.writeHead(404).end("put a parcel on the scale\\n");
  res.end(\`\${kilos} kilos: \${price(kilos)} kroner\\n\`);
}).listen(3000, () => console.log("the scale is ready"));
`;
const build = (vm, version, sum) => vm.mustExec(`docker build -q -t ${IMAGE}:latest -`, { input: `FROM node:24-alpine
LABEL org.opencontainers.image.vendor="Vekt" org.opencontainers.image.version="${version}"
RUN echo ${Buffer.from(program(sum)).toString("base64")} | base64 -d > /scale.mjs
CMD ["node", "/scale.mjs"]
` });
export async function prepare(vm) {
  await build(vm, "4.0.2", "49 + 8 * kilos");
  await build(vm, "4.1.0", "49 + 8 * Math.ceil(kilos)");
}
// Bergen runs since June. This morning, Oslo was started again, and by then latest was another one
export async function after(vm) {
  const now = (await vm.mustExec("date -u '+%F %T'")).trim();
  await vm.clock("2026-06-11 07:02"); await vm.mustExec("sh system.sh bergen");
  await vm.clock(now);
  await build(vm, "5.0.0", "59 + 9 * Math.ceil(kilos)"); await vm.mustExec("sh system.sh oslo");
}
// Both must answer. A program that has just started gets some seconds
export async function ready(vm) { return (await vm.answers(PORTS.oslo)) && vm.answers(PORTS.bergen); }

async function scales(vm) {
  const wrong = [];
  for (const [town, port] of Object.entries(PORTS)) {
    const Town = town[0].toUpperCase() + town.slice(1), [first, ...rest] = await vm.web(KILOS.map((kilos, i) => `${i ? "" : vm.patient} 'http://127.0.0.1:${port}/?kilos=${kilos}'`));
    if (first.code !== "200") { wrong.push(`The scale in ${Town} does not answer at port ${port}.`); continue; }
    const bad = [first, ...rest].map((a, i) => [KILOS[i], a.body.trim()]).find(([kilos, said]) => said !== `${kilos} kilos: ${price(kilos)} kroner`);
    if (bad) wrong.push(`The scale in ${Town} says: "${bad[1].slice(0, 60)}". The list on the wall says ${price(bad[0])}.`);
  }
  if (wrong.length && !(await vm.exec(`for i in $(docker images -aq --no-trunc | sort -u); do docker inspect -f '{{index .Config.Labels "org.opencontainers.image.version"}}' $i; done`)).out.includes("4.1.0")) wrong.push("The program that asked for the right price is no longer on this machine, and Vekt does not have it any more. Only a reset helps: npx still-up reset");
  return wrong;
}

export const goals = [
  {
    id: "same", title: "Two prices",
    message: `Thursday 3 September, 08:20. Nordlys Parcels has two offices now, and in each there is a scale that says what a parcel costs.

INGRID: A customer is standing here, and he is angry. In Bergen, his parcel of 5 kilos cost 89 kroner. The same parcel costs 104 in Oslo!

MAJA: That cannot be. Both scales have the same program, from the company Vekt. Look at system.sh: the very same line for both.

INGRID: On the wall it says 89. What did you do to Oslo?

MAJA: Nothing! The machine in Oslo was off this morning, and I started it again. That is all.

I called Vekt, too. They say: "Which version do you have? We only have the newest one." And I said: "The latest!"`,
    expressions: { "INGRID: A customer is standing": "frustrated", "INGRID: On the wall": "frustrated", "MAJA: That cannot": "worried", "MAJA: Nothing!": "frustrated" },
    goal: `Both scales must say the prices of the list on the wall, prices.txt:
  Oslo    http://localhost:8301/?kilos=5
  Bergen  http://localhost:8302/?kilos=5

The containers keep their names. Be careful with Bergen: it is the only one that is right.`,
    hints: [
      "Compare the two:  docker ps  Look at the column IMAGE, and since when each of them runs.",
      "A name such as vekt/scale:latest is only a label that is stuck on an image. When a new one comes, the label moves to it. The old image is still there, without a name:  docker images -a",
      "Every container knows exactly which image it was made from:  docker inspect -f '{{.Image}}' bergen  And the image knows its version:  docker inspect -f '{{json .Config.Labels}}' bergen",
      "Give that image a name of its own:  docker tag $(docker inspect -f '{{.Image}}' bergen) vekt/scale:4.1.0  Write this name into system.sh, in the place of vekt/scale:latest, and then:  sh system.sh oslo",
    ],
    async check({ vm }) {
      const wrong = await scales(vm);
      return wrong.length ? { wrong } : { right: "89 kroner in Oslo, and 89 in Bergen. Ingrid gives the customer his 15 kroner back." };
    },
  },
  {
    id: "stays", title: "And the next one?",
    message: `INGRID: And tomorrow? If somebody pulls the plug in Bergen, does it cost something else again?

MAJA: Vekt sends us new versions whenever they like. Some of them are good! But I want to be the one who decides when we take one.

INGRID: And not on a morning with a queue up to the street.`,
    expressions: { "INGRID: And tomorrow": "worried", "INGRID: And not on": "frustrated" },
    goal: `Vekt will send another version tonight, and it will be the new latest. After that we run  sh system.sh , for both scales. Nothing may change, until somebody changes system.sh.`,
    hints: [
      "What exactly does system.sh ask for? If it is a name that Vekt can move, then Vekt decides.",
      "The label latest says nothing about which one it is, only that somebody has stuck it there last. system.sh needs a name that stays with one image.",
      "In system.sh, for both scales:  vekt/scale:4.1.0  in the place of  vekt/scale:latest  This name must exist on the machine:  docker images  lists them. Hint 4 of the last task shows how to make it.",
    ],
    async check({ vm }) {
      const wrong = await scales(vm); if (wrong.length) return { wrong };
      const old = (await vm.exec(`docker inspect -f '{{.Id}}' ${IMAGE}:latest`)).out.trim();
      try {
        await build(vm, "5.1.0", "1"); await vm.exec("sh system.sh");
        const then = await scales(vm);
        if (then.length) wrong.push("Vekt has sent a new version, which is a bit too cheap. Nobody has changed system.sh, we only ran it again.", ...then);
      } finally {
        const mine = (await vm.exec(`docker inspect -f '{{.Id}}' ${IMAGE}:latest`)).out.trim();
        await vm.exec(`${old ? `docker tag ${old} ${IMAGE}:latest` : `docker rmi ${IMAGE}:latest`}; sh system.sh`); if (mine !== old) await vm.exec(`docker rmi ${mine}`);
      }
      return wrong.length ? { wrong } : { right: "Vekt has sent a version in which each parcel costs 1 krone. The scales in Oslo and Bergen did not care." };
    },
  },
];

export const end = `MAJA: I called Vekt once more. "Which version do you have?" And I said: "4.1.0!" They were so quiet that I heard their coffee machine.

What happened: both scales had the same line in system.sh, but not the same program. The name latest had moved to a newer image in the meantime. Bergen still ran what the name meant in June, and Oslo got what it meant this morning. A restart was enough to change the price.

To take with you: latest is not a version. It only says which image got that name last. Write down exactly which one you run, and a restart is again only a restart. Then a new version is a change like any other: you decide on it, you try it, and you know the way back. And before you throw away the old one, look whether it is the only one that works.`;
export const endExpressions = { "MAJA: I called Vekt": "proud" };
