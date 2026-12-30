// SPOILERS. The story, the hints and the checks of level bob. Play it first.
const RIGHT = "5 kilos: 89 kroner";
const website = async vm => (await vm.web([`${vm.patient} http://127.0.0.1:8300/`]))[0];
const tablets = async vm => (await vm.exec("docker run --rm --network parcels --entrypoint curl nginx:alpine -s -m 5 'http://bob:3000/?kilos=5'")).out.trim() === "89";

async function look(vm, all) {
  const wrong = [], now = async () => {
    const page = await website(vm);
    if (page.code !== "200") return ["The website does not answer."];
    return [...page.body.includes(RIGHT) ? [] : ["The website does not know what a parcel of 5 kilos costs."], ...!all || await tablets(vm) ? [] : ["The tablets in the vans do not know what a parcel of 5 kilos costs."]];
  };
  const see = async () => {   // a program that has just started gets some seconds
    let found; for (let i = 0; i < 4; i++) { if (i) await vm.exec("sleep 2"); found = await now(); if (!found.length) break; }
    return found;
  };
  if ((await vm.exec("docker inspect -f '{{.State.Running}}' prices")).out.trim() !== "true") return ["No container with the name prices runs. Maja wants to keep that name."];
  wrong.push(...await see()); if (wrong.length) return wrong;
  // As after a night when the machine was off: somebody else is first, and gets the address that prices had
  await vm.exec(`docker stop -t 2 prices; for n in $(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' prices); do docker run -d --rm --label still-up-check --network $n --entrypoint sleep nginx:alpine 300; done; docker start prices`);
  try { if ((await see()).length) wrong.push("At first all was well. Then we started the containers again, in another order, and the price was gone. Containers do not always get the same address."); }
  finally { await vm.exec("docker rm -f $(docker ps -q --filter label=still-up-check)"); }
  return wrong;
}

export const goals = [
  {
    id: "price", title: "We do not know",
    message: `Wednesday 6 May, 09:10.

INGRID: The website says: "A parcel of 5 kilos: we do not know". Of course we know! It is 89 kroner!

MAJA: Oh. Yesterday evening I tidied up. The containers had such strange names, and now each is called what it does. I changed nothing else, really. And now the log of the website is full of somebody called Bob. Who is Bob?

JONAS, on the phone: Bob? No idea. Never heard of him.`,
    expressions: { "INGRID: The website says": "shocked", "JONAS, on the phone: Bob": "worried", "MAJA: Oh. Yesterday": "worried" },
    goal: `Make the website show the price again: http://localhost:8300

The containers keep Maja's new names.`,
    hints: [
      "Read what the website says about it:  docker logs web  And look for that name in system.sh.",
      "In a Docker network, a container is found by its name. Which containers are there now, and what is the one called that knows the prices?  docker ps",
      "Change the name after PRICES= and start the website again:  sh system.sh web  If it still does not find it: are the two in the same network?  docker network inspect parcels  lists who is in it.",
      "In system.sh, the containers web and tablet have  --network parcels  and prices does not. Containers find each other by name only in a network that they share. Add it, and then:  sh system.sh prices",
    ],
    async check({ vm }) {
      const wrong = await look(vm, false);
      return wrong.length ? { wrong } : { right: "89 kroner. And it is still there when the containers start in another order." };
    },
  },
  {
    id: "tablets", title: "Bob is not gone",
    message: `INGRID: The drivers are calling. The tablets in the vans show no prices since yesterday.

MAJA: Those are not ours, we bought them. I cannot change the program on them. I looked at what they ask for, and... they ask for Bob, too.

JONAS: Bob! Now I remember. That was the first computer of this company. It stood under my bed.`,
    expressions: { "INGRID: The drivers are calling": "frustrated", "JONAS: Bob!": "happy" },
    goal: `Make the prices reachable for the tablets as well. They ask  http://bob:3000  in the network parcels, and that cannot be changed. The container tablet does the same as they do:
  docker logs --tail 3 tablet

The website goes on working, and the containers keep Maja's names.`,
    hints: [
      "The tablets need a Bob, and Maja wants no container with that name. Can a container have two names?",
      "docker run --help | grep -i alias",
      "In system.sh, for prices, next to --network parcels:  --network-alias bob  And then:  sh system.sh prices",
    ],
    async check({ vm }) {
      const wrong = await look(vm, true);
      return wrong.length ? { wrong } : { right: "The website asks for prices, the tablets ask for Bob, and both get the same answer." };
    },
  },
];

export const end = `JONAS: Good old Bob. He had a fan like a vacuum cleaner.

What happened: programs find each other by name, and the name of this container was not only a label. The website asked for it, and so did the tablets. When Maja gave it a better name, nobody told them. And while tidying up, the container also lost its network, and without a common network not even the right name helps.

To take with you: before you change a name, find out who uses it: search the files, and look at who asks. Some of those who ask are not yours, so keep the old name as a second one for a while. Use names and not addresses, because addresses change. And give things names that say what they do. Then nobody has to ask who Bob is.`;
export const endExpressions = { "JONAS: Good old": "happy" };
