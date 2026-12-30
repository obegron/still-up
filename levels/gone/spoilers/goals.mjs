// SPOILERS. The story, the hints and the checks of level gone. Play it first.
const SITE = "http://localhost:8300";
const WHO = "Geir Siri Tor Liv Anna Ola Kari Nils Ida Lars Eva Per Mona Jon Erik Tuva Odd Maja Una Finn".split(" ");
const WHAT = ["my parcel was here before I was", "the driver even waved", "a bit wet, but whole", "thank you for the stairs", "faster than my brother", "the dog liked the driver", "found it behind the flowers, as you said", "again, please"];
const OLD = Array.from({ length: 37 }, (_, i) => `${WHO[i * 7 % 20]}: ${WHAT[i * 3 % 8]} (${1 + i * 11 % 28} March)`), NEW = ["Mona: happy easter to you too!", "Lars: where are all the others?"];

export async function before(vm) {   // the website of last week, with its guest book
  await vm.mustExec("sed 's/ -e GREETING=\"Happy Easter!\"//' system.sh | sh && docker exec -i www sh -c 'mkdir -p /data && cat > /data/guestbook.txt'", { input: OLD.join("\n") + "\n" });
}
export async function after(vm) {
  await vm.mustExec("docker exec -i www sh -c 'cat >> /data/guestbook.txt'", { input: NEW.join("\n") + "\n" });
}

async function book(vm) {
  const [home] = await vm.web([`${vm.patient} ${SITE}/`]), { out } = await vm.exec("docker exec www cat /data/guestbook.txt");
  const lines = out.trim().split("\n"), count = Number(/(\d+) guests wrote/.exec(home.body)?.[1] ?? -1);
  return { lines, count, up: home.code === "200", old: OLD.filter(line => !lines.includes(line)).length, late: NEW.filter(line => !lines.includes(line)).length, twice: lines.length - new Set(lines).size };
}
function judge({ up, old, late, twice }) {
  const wrong = [];
  if (!up) wrong.push("The website http://localhost:8300 does not answer.");
  if (old) wrong.push(`${old} of the ${OLD.length} old entries are not in the guest book.`);
  if (late) wrong.push(`${late} of the two entries that were written today are gone.`);
  if (twice > 0 && up) wrong.push(`${twice} entries are there twice.`);
  return wrong;
}

export const goals = [
  {
    id: "find", title: "Where are the others?",
    message: `Thursday 2 April, 11:30. Tomorrow is a holiday, and the van has rabbit ears.

INGRID: The guest book! 37 people had written in it, such nice things. I wanted to print it and put it on the wall. Now there are two entries, and both are from today.

JONAS: I only put "Happy Easter!" on the website, an hour ago. I ran system.sh, as always. The files of the website are all there, look into the folder www!

INGRID: Did you throw my guest book away?`,
    expressions: { "INGRID: The guest book": "shocked", "INGRID: Did you throw": "frustrated" },
    goal: `Bring the 37 entries back into the guest book at ${SITE}. The two of today should stay.

Read system.sh before you run it. It does more than start something.`,
    hints: [
      "The program writes the guest book to a file. www/server.mjs says at the beginning which one. In which computer is that file: yours, the machine, or a container?",
      "docker ps -a  shows all containers, also those that have stopped. system.sh keeps one of them. Do not run it now: it would throw exactly that one away.",
      "A stopped container still has its files, and docker cp gets them out:  docker cp www-before:/data/guestbook.txt old.txt",
      "Put both together, the old ones first, and bring them back:  docker exec www cat /data/guestbook.txt >> old.txt  and  docker cp old.txt www:/data/guestbook.txt",
    ],
    async check({ vm }) {
      const now = await book(vm), wrong = judge(now);
      if (now.old && (await vm.exec("docker ps -a --format '{{.Names}}' | grep -q before && docker cp www-before:/data/guestbook.txt - | grep -q Geir")).code) wrong.push("And no container has them any more. Only a reset helps: npx still-up reset");
      return wrong.length ? { wrong } : { right: "All 39 entries are there. Ingrid prints them, on yellow paper." };
    },
  },
  {
    id: "keep", title: "Easter ends",
    message: `INGRID: Thank you! And on Tuesday, "Happy Easter!" has to go again.

JONAS: Then I run system.sh. Oh.

INGRID: Yes. Oh.`,
    expressions: { "INGRID: Yes. Oh": "frustrated", "INGRID: Thank you!": "happy", "JONAS: Then I run": "worried" },
    goal: `Change system.sh, so that Jonas can run it as often as he likes, and the guest book stays.

Your 39 entries must still be there afterwards. Keep a copy of them before you try things.`,
    hints: [
      "A container that is replaced takes its files with it. What must live longer has to be somewhere else. The website's own files show how: look at the option -v in system.sh.",
      "docker run -v guestbook:/data ...  gives the container a volume, a place with the name guestbook that Docker keeps when the container goes. Or use a folder of yours:  -v \"$PWD/data:/data\"",
      "A new volume is empty. So first make a copy:  docker exec www cat /data/guestbook.txt > copy.txt  Then change system.sh and run it, and bring the copy into the new container with docker cp.",
      "Test it as Jonas would: run  sh system.sh  twice, and look at the guest book after each time.",
    ],
    async check({ vm }) {
      const now = await book(vm), wrong = judge(now);
      if (wrong.length) return { wrong };
      const extra = `Jonas: this is only a test ${Date.now() % 1e6}`;
      await vm.exec("docker exec -i www sh -c 'cat >> /data/guestbook.txt'", { input: `${extra}\n` });
      const said = await vm.exec("sh system.sh && sleep 1 && sh system.sh"), then = await book(vm), kept = then.lines.includes(extra);
      // The test entry goes again, and a player who has not solved it yet gets everything back
      await vm.exec("docker exec -i www sh -c 'cat > /data/guestbook.txt'", { input: now.lines.join("\n") + "\n" });
      if (said.code) wrong.push(`Jonas ran system.sh twice, and it ended with an error: ${(said.err + said.out).trim().split("\n").at(-1).slice(0, 150)}`);
      if (!then.up) wrong.push("Jonas ran system.sh twice. After that, the website did not answer.");
      else if (then.old || then.late || !kept) wrong.push(`Jonas ran system.sh twice. After that, the guest book had ${Math.max(then.count, 0)} entries instead of 40. We have put yours back.`);
      return wrong.length ? { wrong } : { right: "Jonas ran system.sh twice, and the guest book did not even notice." };
    },
  },
];

export const end = `INGRID: It is on the wall now. "The driver even waved" is my favourite.

What happened: the program wrote the guest book into its own container. An update does not change a container, it makes a new one, with new, empty files. The old one was still there, stopped and with another name, and the next update would have deleted it.

To take with you: containers are for throwing away, data is not. So give data a place of its own, a volume or a folder. Ask of every program: what does it write, and where? And read a script before you run it a second time.`;
