// SPOILERS. The story, the hints and the checks of level hello. Play it first.
const SITE = "http://localhost:8300", FALL = `${SITE}/track?number=100%25`;   // what a browser sends when somebody types 100%
const fine = answer => answer.code === "200" && answer.body.includes("Nordlys Parcels");

// The night before: some visitors, and one that is too much
export async function after(vm) {
  await vm.web([`${SITE}/`, `${SITE}/track?number=NP1007`, `${SITE}/track?number=NP1031`, FALL]);
  await vm.clock("2026-02-02 08:05");
}

export const goals = [
  {
    id: "up", title: "The website is gone",
    message: `Monday 2 February, 08:05. Your first day at Nordlys Parcels: three people, one van, one website.

INGRID, customer service: Good morning, and welcome! You know about computers, yes? Our website does not answer. It worked when I went to bed.

JONAS, who built it: It runs in a container named "www". I have to drive the van today. You will manage!`,
    expressions: { "INGRID, customer service": "happy" },
    goal: `Bring the website back. Everything happens in the machine. This opens a shell there, and exit leaves it again:
  npx still-up shell

The website should be at http://localhost:8300, also in the browser of your own computer.`,
    hints: [
      "docker ps  shows the containers that run now. Is the website among them?",
      "docker ps -a  also shows those that have stopped, and when. docker logs www  shows the last words of this one.",
      "A stopped container is not gone. It can be started again, with its name:  docker start www",
    ],
    async check({ vm }) {
      const [answer] = await vm.web([`${vm.patient} ${SITE}/`]);
      if (fine(answer)) return { right: "The website is back." };
      const state = (await vm.exec("docker inspect -f '{{.State.Status}}' www")).out.trim();
      return { wrong: [state === "running" ? "The container www runs, but the website does not answer as it should." : "http://localhost:8300 does not answer."] };
    },
  },
  {
    id: "stay", title: "And tonight?",
    message: `INGRID: It is back, thank you! That was quick.

But what if it happens again tonight? Somebody wrote to us at 03:12: "I typed 100% into your parcel search, and now nothing works any more." I like my sleep, and you like yours.`,
    expressions: { "INGRID: It is back": "happy" },
    goal: `Make sure that the website is there in the morning, even if somebody does the same again.

There are two ways, and either is fine: a website that gets up again by itself, or one that does not fall. Real companies want both.`,
    hints: [
      "First make it fall yourself, then you can test your repair:  type 100% into the parcel search, or  wget -qO- 'http://localhost:8300/track?number=100%25'  And then: docker logs www",
      "For a website that gets up by itself: Docker can start a container again when its program ends. Look for the word restart in  docker update --help",
      "docker update --restart unless-stopped www  does it for the container that is there. In system.sh the same option belongs to docker run, for the next container.",
      "For a website that does not fall: docker logs www names the line in www/server.mjs. That line decodes the text, but is it still encoded there? Leave decodeURIComponent out, or put try { ... } catch { ... } around it. After a change:  docker restart www",
    ],
    async check({ vm }) {
      const started = async () => (await vm.exec("docker inspect -f '{{.State.StartedAt}}' www")).out.trim();
      if (!fine((await vm.web([`${vm.patient} ${SITE}/`]))[0])) return { wrong: ["http://localhost:8300 does not answer now, before anybody did anything."] };
      const before = await started();
      for (let i = 0; i < 2; i++) {
        // Asks once, and then gives it up to 20 seconds to come back
        const [, last] = await vm.web([FALL, `--retry 20 --retry-delay 1 --retry-all-errors --retry-max-time 20 ${SITE}/`]);
        if (!fine(last)) return { wrong: ["Somebody typed 100% into the parcel search, and the website was gone, also 20 seconds later."] };
      }
      return { right: await started() === before ? "Somebody typed 100% twice, and the website did not even fall."
        : "Somebody typed 100% twice. The website fell, and got up by itself both times." };
    },
  },
];

export const end = `INGRID: Good night, then!

What happened: in a web address, "%" begins a code, so a browser sends "100%" as "100%25". The program decoded that twice. The second time it found "100%", which is no complete code, and that one unexpected error ended the whole website.

To take with you: docker ps -a, docker logs and docker start find and cure a lot. A program that starts again by itself gives you sleep, but it also hides the reason. So look into the logs in the morning, and repair that too.`;
export const endExpressions = { "INGRID: Good night": "happy" };
