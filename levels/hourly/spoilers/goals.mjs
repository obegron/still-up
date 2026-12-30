// SPOILERS. The story, the hints and the checks of level hourly. Play it first.
const SITE = "http://localhost:8300", SIZE = 480 * 800, MANY = 320;   // so many labels need far more than 100 MB

// Asks for many labels. "{}" is a number from 1 on. Returns how many were right
async function ask(vm, address, count = MANY) {
  const { out } = await vm.exec("docker run --rm -i --network host --entrypoint sh nginx:alpine", { input: `curl -s --fail-early -m 10 -o /dev/null -w '%{http_code} %{size_download}\\n' '${SITE}${address.replace("{}", `[1-${count}]`)}'\n` });
  return out.split("\n").filter(line => line === `200 ${SIZE}`).length;
}
export async function after(vm) {   // it has just happened again
  await ask(vm, "/label/5001?time=0{}", 200); await vm.answers(8300);
}

// The same program from the first request to the last, within its limit
async function survive(vm, address, what) {
  const state = async () => (await vm.exec("docker inspect -f '{{.State.StartedAt}} {{.RestartCount}}|{{.HostConfig.Memory}}' labels")).out.trim().split("|");
  await vm.web([`${vm.patient} ${SITE}/`]);
  const [before, limit] = await state();
  if (!before) return ["There is no container with the name labels."];
  if (!(Number(limit) > 0 && Number(limit) <= 100 * 1024 ** 2)) return ["labels may use more than 100 MB now. That only makes it take longer until it falls, and then it takes the memory of the others with it. Please give it its old limit back."];
  if (await ask(vm, "/label/50{}?time=1", 3) + await ask(vm, "/label/500{}?time=1", 9) < 9) return ["The scanners do not get the right labels."];
  const right = await ask(vm, address), [then] = await state();
  if (then !== before) return [`${what} After ${right} labels, the program was gone, and Docker started it again.`];
  return right < MANY ? [`${what} Only ${right} of ${MANY} got their label.`] : [];
}

export const goals = [
  {
    id: "same", title: "No label for 5004",
    message: `Tuesday 19 May, 10:15. Nordlys Parcels has fourteen people. Each parcel has a label now, and the vans have scanners.

INGRID: The drivers complain. Every few minutes, their scanners show an error, for some seconds. Then it works again.

MAJA: The program that makes the labels seems fine. It runs, I looked. And when I look again, it runs since one minute. That is strange, I have not touched it since April!

JONAS: I gave it 100 MB of memory. That is a lot for a few labels.`,
    expressions: { "INGRID: The drivers complain": "worried", "JONAS: I gave it": "proud", "MAJA: The program that": "proud" },
    goal: `Find out why the container "labels" starts again and again, and repair the reason. Its limit of 100 MB must stay: the machine has other work to do.

There are only 60 parcels today. The scanners ask for the same ones all the time. This shows how the program is:
  wget -qO- http://localhost:8300/`,
    hints: [
      "docker ps  shows since when it runs. How did it end the last time? Its last words are in  docker logs labels",
      "Watch it for a minute:  docker stats labels  What happens with its memory? And how many labels does it keep, for 60 parcels?",
      "The program keeps each label, so that it is faster the next time. Look into labels/server.mjs: under which name does it keep them? And look at what a scanner asks for, in scanners.sh.",
      "The address is a new one each time, as it has the time in it. So no label is ever found again. Which part of the address says which label it is? Keep it under that:  made.has(number), made.set(number, ...), made.get(number)",
      "After a change in labels/server.mjs:  docker restart labels",
    ],
    async check({ vm }) {
      const wrong = await survive(vm, "/label/5012?time=7{}", `The scanners asked for the label of one parcel ${MANY} times.`);
      return wrong.length ? { wrong } : { right: `The scanners asked for the same label ${MANY} times, and the program stayed calm, and small.` };
    },
  },
  {
    id: "many", title: "We will be bigger",
    message: `INGRID: No complaints since this morning! The drivers say hello.

Now listen, this is still a secret: from June on, we carry the parcels of a big shoe shop. Not 60 a day. Six hundred, or more!

MAJA: Then I should better look at that program again. Every parcel has a label of its own...`,
    expressions: { "MAJA: Then I should": "worried" },
    goal: `Make sure that the program also survives many different parcels, still with 100 MB.`,
    hints: [
      "How big is one label? labels/server.mjs says how many points it has, one byte each. How many of those fit into the 60 MB that it has for its data?",
      "A program that keeps things needs a rule for when to throw them away. Or is it fast enough without keeping anything? Try it.",
      "A Map remembers the order. This throws away the oldest one when there are more than 100:  if (made.size > 100) made.delete(made.keys().next().value);",
    ],
    async check({ vm }) {
      const wrong = await survive(vm, "/label/2{}000?time=1", `${MANY} different parcels needed a label.`);
      return wrong.length ? { wrong } : { right: `${MANY} different parcels got their labels, and the program never needed more than its 100 MB.` };
    },
  },
];

export const end = `INGRID: Six hundred pairs of shoes. We need a bigger garage.

What happened: the program kept every label, to be faster. But it kept them under the whole address, and the scanners put the time into it. So each request was a new one, nothing was ever found again, and the memory filled up. At its limit, the program ended, and Docker started it again: that is why it always seemed fine.

To take with you: "it runs" is not enough, ask since when. A program that dies at regular intervals is often one that grows. More memory only makes the interval longer. And whoever keeps something must also know when to throw it away.`;
