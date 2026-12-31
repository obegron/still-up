// SPOILERS. The story, the hints and the checks of level office. Play it first.
const PUBLIC = "203.0.113.1";

export const ready = async vm => (await vm.exec("for i in $(seq 60); do wget -qO- -T 2 http://127.0.0.1/ >/dev/null 2>&1 && exit 0; sleep 0.5; done; exit 1")).code === 0;

// What a stranger gets, and what we get in the machine itself
async function ask(vm) {
  const outside = (port, waits = "") => vm.exec("docker run --rm -i --network internet --entrypoint sh nginx:alpine", { input: `${vm.PATIENTLY}\n${waits} curl -s -m 5 -w '\n#### code %{http_code}\n' http://${PUBLIC}:${port}/\n` });
  const [website, office, inside, insideOffice] = [await outside(80, "patiently 5"), await outside(4000), await vm.exec("wget -qO- -T 5 http://127.0.0.1/"), await vm.exec("wget -qO- -T 5 http://127.0.0.1:4000/")];
  return { website: website.out.includes("on its way"), office: /Office/.test(office.out), inside: inside.out.includes("on its way"), insideOffice: /Office/.test(insideOffice.out) };
}

export const goals = [
  {
    id: "open", title: "Works for me",
    message: `Thursday 19 February, 09:20. Nordlys Parcels has a new machine, and a sign on the van with the address of the website.

INGRID: A customer stands here with her telephone, and she says that our website does not exist. But I see it, look!

JONAS: I see it too. I set up the new machine last night, and I tried everything. Then it is her telephone.

INGRID: She is the fifth today.`,
    expressions: { "INGRID: A customer stands": "worried", "INGRID: She is the fifth": "frustrated", "JONAS: I see it too": "proud" },
    goal: `Make the website reachable for everybody. In the machine, this works already:
  wget -qO- http://127.0.0.1/

For the customers, our machine has the address ${PUBLIC}. The container "outside" is a computer somewhere on the internet:
  docker exec outside curl -s -m 5 http://${PUBLIC}/`,
    hints: [
      "Ask in both ways, from the machine and from outside. The program is the same, so the difference must be on the way to it.",
      "docker ps  shows for each container which ports are open, and at which address. Compare the two in the column PORTS.",
      "127.0.0.1 is a special address: it means \"this computer\", on every computer. Who can come in through it?",
      "system.sh opens the ports with -p. Without an address in front, a port is open for everybody:  -p 80:3000  Change it, and then:  sh system.sh",
    ],
    async check({ vm }) {
      const { website, inside } = await ask(vm);
      if (website) return { right: "The customer with the telephone smiles. She sees the website." };
      return { wrong: [inside ? "It still works only in the machine itself. The customer sees nothing." : "Now the website does not answer at all, not even in the machine."] };
    },
  },
  {
    id: "closed", title: "She sees more than that",
    message: `THE CUSTOMER: Oh, nice, it works. And who is Geir Eide?

INGRID: Excuse me?

THE CUSTOMER: My son here played with the address. He put :4000 behind it, and now there is a list with names and telephone numbers.

JONAS: That is our office page! Nobody knows that address!`,
    expressions: { "INGRID: Excuse me": "worried", "JONAS: That is our office": "shocked", "THE CUSTOMER: My son": "shocked", "THE CUSTOMER: Oh, nice": "happy" },
    goal: `The office page must be reachable only from the machine itself, where Ingrid and Jonas use it:
  wget -qO- http://127.0.0.1:4000/

The website must stay open for everybody.`,
    hints: [
      "You have just learned what makes a port open for everybody, and what makes it open only for the machine itself.",
      "Look at the other line with -p in system.sh. It is the opposite of what the first one was.",
      "-p 127.0.0.1:4000:4000  opens the port only for the machine itself. Then:  sh system.sh",
    ],
    async check({ vm }) {
      const { website, office, insideOffice } = await ask(vm), wrong = [];
      if (office) wrong.push("A stranger still sees the office page, with names and telephone numbers.");
      if (!website) wrong.push("Customers do not see the website any more.");
      if (!insideOffice) wrong.push("Ingrid cannot open the office page any more: http://127.0.0.1:4000 in the machine does not answer.");
      return wrong.length ? { wrong } : { right: "Strangers see the website and nothing else. Ingrid sees both." };
    },
  },
];

export const end = `INGRID: She sent a parcel, by the way. And her son wants to work here one day.

What happened: Jonas opened two ports and mixed up the two ways. The website was open only at 127.0.0.1, which is always the computer that you sit at. The office page was open at every address, for the whole world.

To take with you: "it works for me" says only that it works from where you are. So test from where the customers are. And an address that nobody knows is not a secret: children find it, and so do programs that try all of them, day and night.`;
export const endExpressions = { "INGRID: She sent": "happy" };
