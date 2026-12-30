// SPOILERS. The story, the hints and the checks of level settings. Play it first.
const FILE = "/etc/nordlys/settings.json", SECRET = "yellow-van-7";
const settings = JSON.stringify({ phone: "555-0190", hours: "8 to 16", mailPassword: SECRET }, null, 2) + "\n";

export const before = vm => vm.mustExec(`umask 022; mkdir -p /etc/nordlys; cat > ${FILE}; chmod 600 ${FILE}`, { input: settings });

async function look(vm) {
  const [page] = await vm.web([`${vm.patient} http://127.0.0.1:8300/`]), wrong = [];
  if (page.code !== "200") wrong.push("The website does not answer.");
  else if (page.body.includes("000-0000")) wrong.push("The website still tells customers to call 000-0000.");
  else if (!page.body.includes("555-0190")) wrong.push("The website shows a telephone number, but not that of Nordlys Parcels.");
  if ((await vm.exec("docker exec www id -u")).out.trim() === "0") wrong.push("The website runs as root now. When a stranger finds a hole in it, they are root as well. It should stay the user node.");
  if (!(await vm.exec(`cat ${FILE}`)).out.includes(SECRET)) wrong.push(`${FILE} is gone, or the password for the mail is not in it any more. If you have no copy: npx still-up reset`);
  return { wrong, page: page.body };
}

export const goals = [
  {
    id: "phone", title: "000-0000",
    message: `Monday 2 March, 08:45. The telephone has been silent since Friday.

INGRID: At first I thought: how nice. But look at our website! "Call us: 000-0000. Open: sometimes." Who writes such a thing?

JONAS: Nobody! The right number is in the settings. On Friday I moved them to where grown-up companies have them, to /etc/nordlys. I made the folder myself, and I can read the file. It is all in there!`,
    expressions: { "INGRID: At first": "worried", "JONAS: Nobody!": "proud" },
    goal: `Make the website show the right telephone number again: http://localhost:8300

The settings stay in ${FILE}, in the machine, and the website goes on running as the user node.`,
    hints: [
      "Programs often say what hurts them:  docker logs www",
      "\"Permission denied\" means: the file is there, but this user may not read it. Who may?  ls -l /etc/nordlys",
      "-rw------- are the rights: read and write for the owner, then nothing for the group, and nothing for all others. The owner is root. As whom does the website run?  docker exec www id",
      `chmod changes the rights:  chmod a+r ${FILE}  lets everybody read. The website looks only when it starts, so then:  docker restart www`,
    ],
    async check({ vm }) {
      const { wrong } = await look(vm);
      return wrong.length ? { wrong } : { right: "The website shows 555-0190, and the telephone rings already." };
    },
  },
  {
    id: "secret", title: "Not for everybody",
    message: `INGRID: Three calls in five minutes! And they all ask the same: can you stay open until 18? We can. From today.

MAJA, who begins today as the first developer: Hello! Jonas gave me an account on the machine, so I looked around. Is it right that the password of the company's mail is in that file with the opening hours? Not everybody who has an account here should be able to read that. Me neither.`,
    goal: `Change the opening hours on the website to "8 to 18".

And see to it that only root and the user of the website can read ${FILE}: nobody else who has an account on the machine.`,
    hints: [
      `The hours are in the same file. vi ${FILE}  opens it, or without an editor:  sed -i 's/8 to 16/8 to 18/' ${FILE}  Then the website must start again.`,
      "A file has one owner. If the owner is the user of the website, nobody else needs any rights. root may read everything anyway.",
      "chown changes the owner. The machine does not know the name \"node\", only the container does. But for Linux, a user is a number, and that is the same in both:  docker exec www id",
      `chown 1000 ${FILE}  and  chmod 600 ${FILE}  Do it after the change, as some editors make a new file. Then:  docker restart www`,
    ],
    async check({ vm }) {
      const { wrong, page } = await look(vm);
      if (!wrong.length && !page.includes("8 to 18")) wrong.push("The website does not say that you are open from 8 to 18.");
      const other = await vm.exec("docker run --rm --user 4000:4000 -v /etc/nordlys:/look:ro --entrypoint cat nginx:alpine /look/settings.json");
      if (other.out.includes(SECRET)) wrong.push("Anybody with an account on the machine can still read the password of the mail.");
      return wrong.length ? { wrong } : { right: "Open until 18, and Maja sees only \"Permission denied\". She has never been so happy about it." };
    },
  },
];

export const end = `INGRID: Thirty calls today. I liked the silence, too.

What happened: Jonas made the new file as root, and only its owner could read it. So Jonas, who is always root, saw no problem. The website runs as an ordinary user and was not allowed to. It did not stop. It wrote one line into its log, and showed what it had.

To take with you: "I can read it" says nothing about the program, so ask as whom it runs. Give rights to the one who needs them, not to everybody: chmod 777 repairs many things, and opens as many. And a program that quietly takes other settings hides its problem from everyone but the customers.`;
