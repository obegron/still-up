// SPOILERS. The story, the hints and the checks of level pki. Play it first.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), files = path.join(here, "../files");
const PARTNERS = ["acme-logistics", "fjord-freight", "lumen-support"];
const IMAGE = "nginx:alpine";

// The level as it is at the beginning, in `dir`. Returns the right answers. Same result each time.
export function make(dir) {
  fs.cpSync(files, dir, { recursive: true });
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-")), truth = path.join(temp, "truth");
  try {
    execFileSync(process.execPath, [path.join(here, "gen.mjs"), dir, truth]);
    return fs.readFileSync(truth, "utf8").trim().split("\n");
  } finally { fs.rmSync(temp, { recursive: true }); }
}
const world = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-"));
  try { const taken = make(dir); return { taken, customers: JSON.parse(fs.readFileSync(path.join(dir, "customers.json"), "utf8")) }; }
  finally { fs.rmSync(dir, { recursive: true }); }
};

const box = (net, ip, more = "") => `docker run --rm -i --network name=${net},ip=${ip} ${more} --entrypoint sh ${IMAGE}`;
const isCustomer = text => /"phone"/.test(text);

// Each answer of a probe: { group, code, name, body }
export function parse(out) {
  const answers = []; let body = [];
  for (const line of out.split("\n")) {
    const end = /^#### (\S+) (\d+) (.*)$/.exec(line);
    if (end) { answers.push({ group: end[1], code: end[2], name: end[3], body: body.join("\n") }); body = []; } else body.push(line);
  }
  return answers;
}

// Attacks the system from the internet and from the partners' network, both at the same time.
async function attack(vm) {
  const { customers } = world(), of = code => customers.filter(c => c.postcode === code);
  // A postcode where each partner has customers and also some that are not theirs
  const codes = [...new Set(customers.map(c => c.postcode))].filter(code => of(code).length <= 20 &&
    PARTNERS.every(p => { const n = of(code).filter(c => c.partners.includes(p)).length; return n > 0 && n < of(code).length; }));
  const code = codes[Math.floor(Math.random() * codes.length)], id = of(code)[0].id;
  const set = `ID=${id} CODE=${code}\n`, read = name => fs.readFileSync(path.join(here, name), "utf8");
  const certs = [path.join(files, "certs"), path.join(here, "certs")].flatMap(dir => fs.readdirSync(dir).filter(f => /\.(crt|key)$/.test(f))
    .map(f => `cat > /c/${f} <<'END'\n${fs.readFileSync(path.join(dir, f), "utf8")}END\n`)).join("");
  // Programs that have just been started do not listen at once, and that is no fault of the player
  await vm.exec(`docker exec edge sh -c 'for i in $(seq 40); do curl -s -m 5 -o /dev/null http://www:3000/ && curl -s -m 5 -o /dev/null http://partner-api:3000/ && break; sleep 0.5; done'`);
  const [internet, partners, log] = await Promise.all([
    vm.exec(box("internet", "203.0.113.98"), { input: set + read("probe-internet.sh") }),
    vm.exec(box("partners", "198.51.100.98"), { input: `mkdir -p /c\n${certs}${set}${read("probe-partners.sh")}` }),
    vm.exec("docker inspect -f '{{.State.Running}}' partners && docker logs partners"),
  ]);
  const answers = [...parse(internet.out), ...parse(partners.out)];
  if (!answers.some(a => a.group === "www") || !answers.some(a => a.group.startsWith("works:")))
    return { broken: [`The check could not run: ${(internet.err || partners.err).trim().split("\n").at(-1)}`], leaks: [], tried: 0, odd: [], failed: 0 };
  return { ...judge(answers, customers, code), failed: (log.out.match(/ got \d+/g) ?? []).length, calling: log.out.startsWith("true") };
}
export function judge(answers, customers, code) {
  const broken = [], show = ({ partners, ...c }) => c;
  if (answers.filter(a => a.group === "www").some(a => a.code !== "200" || !a.body.includes("Nordlys Parcels")))
    broken.push("The website https://www.nordlys.test does not answer as it should.");
  for (const partner of PARTNERS) {
    const right = JSON.stringify(customers.filter(c => c.postcode === code && c.partners.includes(partner)).map(show));
    for (const a of answers.filter(a => a.group === `works:${partner}`)) {
      if (a.body.trim() === right) continue;
      const old = a.name.includes("old name") ? " when it uses the name b2b.nordlys.test" : "";
      broken.push(a.code !== "200" ? `${partner} cannot work${old}: the answer is ${a.code === "000" ? "nothing at all" : a.code}.`
        : `${partner} gets other customers than its own${old}.`);
      break;
    }
  }
  const leak = answers.filter(a => a.group === "leak");
  return { broken, leaks: leak.filter(a => isCustomer(a.body)), tried: leak.length, odd: answers.filter(a => a.group === "odd" && isCustomer(a.body)) };
}

const edited = dir => ["edge/conf.d", "api"].some(sub => {
  const a = path.join(files, sub), b = path.join(dir, sub);
  try { return fs.readdirSync(b).length !== fs.readdirSync(a).length || fs.readdirSync(a).some(f => !fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f)))); }
  catch { return true; }
});

// Goals 2 and 4 need all of this
function closed(result, dir) {
  const wrong = [...result.broken];
  if (result.calling === false) wrong.push("The container `partners` does not run, so the partners cannot call. `sh system.sh partners` starts it.");
  if (result.leaks.length) wrong.push(`Still open: ${result.leaks.length} of ${result.tried} attempts without a good certificate got customer data.`
    + (edited(dir) ? " You have changed files. Do the running programs know that?" : ""));
  return wrong;
}

export const goals = [
  {
    id: "proof", title: "Is it us?",
    message: `Sunday 27 December, 22:41. Your phone.

INGRID, customer service at Nordlys Parcels: Sorry to wake you. Customers get strange calls. The caller knows their name, street and number. One of our partners asks if the data comes from us.

JONAS, who built the system and is on holiday: Impossible. Nobody reaches customer data without a certificate from our own CA, and no key has been stolen. I have checked it twice.

INGRID: You are on call. Is it us or not?`,
    expressions: { "INGRID, customer service at": "worried", "INGRID: You are on call": "frustrated", "JONAS, who built the system": "proud" },
    goal: `Find out if somebody on the internet, without a certificate, can get customer data from the running system. If so, prove it: change proof.sh so that it prints data of a customer.

What you have:
- www.nordlys.test, the website, is at the public address 203.0.113.10
- partner.nordlys.test, for the partners' programs, is at 198.51.100.10. That is a private line, with certificates
- system.sh shows how everything is started, edge/ is nginx in front, api/ the programs behind it
- logs/ has the logs from 7 December until this afternoon
- the container "outside" is a computer somewhere on the internet. Try things from there:
  docker exec -it outside sh`,
    hints: [
      "Do what a stranger would do. From `outside`, look at everything that the public address shows you, also what curl -v says about the connection.",
      "Follow one request through edge/conf.d with your finger. Which line decides what program answers it? Who decides the value that this line looks at?",
      "Two things came with every request to a website: an address, where it goes, and a name, which the visitor writes on it. Nobody forces the two to fit together.",
      "curl can ask any address for any name:  curl -k --resolve NAME:443:ADDRESS https://NAME/some/path  And api/partner-api.mjs shows which paths there are.",
    ],
    async check({ vm, dir }) {
      const { customers } = world(); let script;
      try { script = fs.readFileSync(path.join(dir, "proof.sh"), "utf8"); } catch { return { wrong: ["There is no proof.sh in your folder."] }; }
      // The last request tells whether the way in is there at all: some repair first and prove later.
      const known = `curl -sk -m 20 --resolve partner.nordlys.test:443:203.0.113.10 https://partner.nordlys.test/api/customers/1001; curl -sk -m 20 https://203.0.113.10/`;
      const mark = "#### known ####", run = box("internet", "203.0.113.98", "--add-host www.nordlys.test:203.0.113.10");
      const [mine, other] = await Promise.all([
        vm.exec(`timeout 60 ${run}`, { input: script }),
        vm.exec(run.replace("203.0.113.98", "203.0.113.97"), { input: `echo '${mark}'; ${known}` }),
      ]);
      if (customers.some(c => mine.out.includes(c.phone))) return { right: "That is a real customer, on a computer without a certificate. It is us." };
      if (other.out.includes("Nordlys Parcels") && !isCustomer(other.out)) return { right: "Your proof shows nothing, but only because you have closed the way in already. That counts." };
      const said = (mine.out + mine.err).trim().split("\n").slice(0, 3).map(line => "  " + line.slice(0, 100)).join("\n");
      return { wrong: [`proof.sh printed no customer.${said ? ` It began with:\n${said}` : " It printed nothing at all."}`] };
    },
  },
  {
    id: "close", title: "Close it",
    message: `INGRID: So it is us. Close it, please, now.

And be careful: the partners' programs call day and night. When they get errors, lorries stand still. Last time somebody "just restarted something", I had Acme on the phone for an hour.

JONAS: That should not even be possible! Whatever you do, do not just block one visitor or one name. The next one tries another.`,
    expressions: { "JONAS: That should": "shocked" },
    goal: `Repair the system so that nobody without a good certificate gets customer data, however they ask. The partners must be able to work as before, each with its own customers.

\`docker logs partners\` shows each call that fails. Can you do it without a single one? Edit the files with your own editor, or with vi in the VM.`,
    hints: [
      "Two programs trust something that they were only told. Look for who says \"the certificate is good\", and how they know.",
      "What can a visitor not choose? The address where the request came in. Each address has a server block of its own.",
      "nginx knows itself whether it has checked a certificate on this connection: $ssl_client_verify. It is even in the log.",
      "The public address needs only one program behind it, whatever the name is. The partners' address too.",
      "A program that starts again is away for a moment. nginx can read its files again without that:  docker exec edge nginx -t && docker exec edge nginx -s reload",
    ],
    async check({ vm, dir }) {
      const result = await attack(vm), wrong = closed(result, dir);
      if (wrong.length) return { wrong, failed: result.failed };
      return { right: `Closed. ${result.tried} attempts to get in, and none worked. All partners get their customers.`, failed: result.failed };
    },
  },
  {
    id: "letters", title: "Who needs a letter?",
    message: `FJORD FREIGHT, a partner: Hello, since tonight our second office gets no customer lists any more. It is the computer at 203.0.113.181, and it asks b2b.nordlys.test, as it has for years. Did you change something?

INGRID: That one is really theirs, I called them. They have deleted what was not for them, so nobody needs a letter because of Fjord.

But somebody else was there. The law says that we must write to everybody whose data they got. And only to those: a letter like that frightens people.`,
    goal: `Find the stranger in the logs. Write the ids of exactly those customers whose data they really received to taken.txt, one per line.

customers.json has not changed since 7 December, so you can work out what each answer contained. In the VM you have awk, grep and sort. On your own computer, use what you like.`,
    hints: [
      "In logs/edge.log, each line has the visitor's address, our address, the name, the request, the status, the number of bytes, and more. Which combination of our address and name should never be there?",
      "Not every request got a customer. Look at the different statuses that the stranger got, and at the number of bytes beside them:  awk '$2 == \"THEIR_ADDRESS\"' logs/edge.log",
      "They did not ask in the same way all the time. Look at the last night too.",
      "For a search, api/partner-api.mjs says which customers are in the answer, and how many at most. The number of bytes in the log tells you if you have it right.",
      "Status 499 means that the visitor hung up before the answer. What did they receive then? But maybe they got the same customer another time.",
    ],
    async check({ dir }) {
      let text;
      try { text = fs.readFileSync(path.join(dir, "taken.txt"), "utf8"); } catch { return { wrong: ["There is no taken.txt in your folder."] }; }
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean), odd = lines.find(line => !/^\d+$/.test(line));
      if (odd) return { wrong: [`taken.txt should have one id per line, and nothing else. This is no id: ${odd.slice(0, 60)}`] };
      const { taken, customers } = world(), mine = new Set(lines), right = new Set(taken), ids = new Set(customers.map(c => String(c.id)));
      const missing = taken.filter(id => !mine.has(id)).length, unknown = [...mine].filter(id => !ids.has(id)).length;
      const extra = [...mine].filter(id => !right.has(id)).length - unknown, wrong = [];
      if (unknown) wrong.push(`${unknown} of your ids are no customers at all.`);
      if (missing) wrong.push(`${missing} customers whose data is gone would get no letter.`);
      if (extra) wrong.push(`${extra} customers would get a letter for nothing.`);
      return wrong.length ? { wrong } : { right: `${taken.length} letters, to the right people and to nobody else.` };
    },
  },
  {
    id: "printer", title: "One more thing",
    message: `JONAS: I could not sleep, so I read your repair. Good work. But something came to my mind.

Our CA has not only signed the partners' certificates. The printers in the office have some too, and once there was a test company with nearly the same name as a partner. That is no problem, is it? They are not partners, so they get nothing. I put a printer's certificate into your folder: certs/printer.crt and certs/printer.key.`,
    goal: `A certificate says who somebody is, not what they may do. Make sure that only the real partners get customer data, each only its own, whatever else our CA has signed.

The computer "outside" cannot reach the partners' address, but a container in the network "partners" can:
  docker run --rm -it --network partners -v /mnt/host/certs:/certs --entrypoint sh nginx:alpine`,
    files: { "certs/printer.crt": "certs/printer.crt", "certs/printer.key": "certs/printer.key" },
    hints: [
      "Ask for a customer with the printer's certificate, and look at what edge and partner-api write in their logs about it.",
      "How does edge make a partner's name out of a certificate? Try in your head: a name with a capital letter, with a digit at the end, or in another field.",
      "What does partner-api do when there is no partner's name? Is that still a good idea?",
      "A list of who may come in is safer than a pattern. $ssl_client_s_dn looks like this:  CN=acme-logistics,O=acme-logistics",
      "To change partner-api without a failed call, start a second one with another name beside it, lead edge to that one, and only then stop the old one.",
    ],
    async check({ vm, dir }) {
      const result = await attack(vm), wrong = closed(result, dir), odd = [...new Set(result.odd.map(a => a.name.split(",")[0]))];
      if (odd.includes("printer")) wrong.push("The printer still gets customer data.");
      if (odd.includes("lookalike")) wrong.push("A company with nearly the same name as a partner gets that partner's customers.");
      if (odd.includes("smuggler")) wrong.push("A printer whose certificate mentions a partner's name in the wrong place gets customer data.");
      if (wrong.length) return { wrong, failed: result.failed };
      return { right: "Only the partners get in, each to its own customers.", failed: result.failed };
    },
  },
];

export const end = `INGRID: Thank you. The letters go out in the morning. Go to bed!

What happened: the edge took the name in a request as proof of the way it had come. But the visitor writes that name. So a request to the public address with the partners' name got the partners' program, and the note "certificate is good" with it, although nobody had asked for one.

Why nobody noticed: the partners' address refused strangers in every test. The log of partner-api said "certificate=SUCCESS", because it only repeats what it is told. The truth was in the log of edge, where the two did not fit together, among thousands of ordinary lines.

How the stranger found it: probably in our own certificate. It lists all our names, and everybody can read it.

What to tell Fjord Freight: their second office has an old address for that name. It must call 198.51.100.10 and show the certificate that they already have.

To take with you: trust what you have checked yourself, not what a message says about itself. And let a missing name mean "nothing", never "everything".`;
