// SPOILERS. The story, the hints and the checks of level midnight. Play it first.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { restore } from "../../../lib/files.mjs";

const files = fileURLToPath(new URL("../files", import.meta.url));

export const prepare = vm => vm.mustExec("apk add --no-cache openssl");   // before the clock moves: downloads need the real date

// The website, as somebody sees it who comes for the first time. Has its own CA file: the player's could be changed.
async function visit(vm) {
  const ca = fs.readFileSync(path.join(files, "ca/ca.crt"), "utf8");
  const { out } = await vm.exec("docker run --rm -i --network internet --entrypoint sh nginx:alpine", { input: `cat > /ca <<'END'\n${ca}END\n
curl -sS -m 20 --retry 3 --retry-delay 1 --retry-connrefused --cacert /ca --resolve www.nordlys.test:443:203.0.113.10 https://www.nordlys.test/ 2>&1` });
  return out.includes("<h1>Nordlys Parcels</h1>") ? undefined : (/curl: \(\d+\) (.*)/.exec(out)?.[1] ?? "no website at all");
}
const failed = async vm => ((await vm.exec("docker logs customers 2>&1")).out.match(/^\S+ \S+ failed:/gm) ?? []).length;

// Does something at other times, and then puts back the clock, the files and nginx, as if nothing had happened.
// The customers sleep meanwhile. `at` gets a time, but never goes back behind the time that it is.
async function elsewhen(vm, dir, work) {
  const now = async () => Number((await vm.mustExec("date -u +%s")).trim()) * 1000;
  const text = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "still-up-")), copy = path.join(temp, "copy");
  fs.cpSync(dir, copy, { recursive: true });
  await vm.exec("docker pause customers");
  const from = await now(), real = Date.now();
  try { return await work(async time => vm.clock(text(Math.max(Date.parse(`${time}Z`), from)))); }
  finally {
    restore(copy, dir, path.join(temp, "changed"));
    await vm.clock(text(from + Date.now() - real));
    await vm.exec("docker rm -f still-up-nobody 2>/dev/null; docker start edge; docker exec edge nginx -s reload; docker unpause customers");
    fs.rmSync(temp, { recursive: true });
  }
}

const today = async vm => { const why = await visit(vm); return why ? [`Customers cannot visit the website now: ${why}`] : []; };

export const goals = [
  {
    id: "tonight", title: "It ends at midnight",
    message: `Sunday 28 June, 21:30. Nordlys Parcels has twenty people and eleven vans.

MAJA, developer: Are you awake? I clicked on the little lock in my browser, just like that. It says that the certificate of our website ends tonight, at midnight!

But the dashboard is green. And the renewal has run every Monday, the log says "renewed OK". So is my browser wrong?

INGRID: What happens at midnight?

MAJA: If it is right, every browser will warn people about us. Nobody will order anything.

JONAS is on a boat, without a phone.`,
    goal: `Find out who is right. Whatever it is, customers must still get in after midnight, without a warning.

The website is https://www.nordlys.test, at 203.0.113.10. \`docker logs customers\` shows each visit that fails. Can you do it without a single one?

The clock in the machine is real: \`date\` shows how long you have. renew.sh is the renewal, dashboard.sh is what the dashboard asks. openssl is there. This shows a certificate in a file:
  openssl x509 -in FILE -noout -text`,
    hints: [
      "Ask the website itself, as a browser does:  openssl s_client -connect 203.0.113.10:443 -servername www.nordlys.test </dev/null | openssl x509 -noout -dates -serial",
      "Now look at the certificates that we have as files, and compare the dates:  find certs -name '*.crt'  Which one does nginx use? edge/default.conf says it.",
      "The renewal has done its work. There is a good certificate, and nobody uses it. A certificate and its key belong together, so they must move together.",
      "nginx reads certificates only when it starts, or when it is told to. This is without a break for the customers:  docker exec edge nginx -t && docker exec edge nginx -s reload",
    ],
    async check({ vm, dir }) {
      const wrong = await today(vm), count = await failed(vm);
      if (wrong.length) return { wrong, failed: count };
      const night = await elsewhen(vm, dir, async at => {
        await at("2026-06-29 00:00:30"); const why = await visit(vm);
        if (why) return `We let the clock run to half a minute past midnight. A customer came, and got: ${why}`;
        await at("2026-07-05 12:00:00"); const later = await visit(vm);
        return later && `Midnight was fine. But a customer on 5 July got: ${later}`;
      });
      if (night) return { wrong: [night], failed: count };
      return { right: "We let the clock run past midnight. The customers came in, and nobody got a warning.", failed: count };
    },
  },
  {
    id: "monday", title: "Every Monday at four",
    message: `MAJA: Phew. My browser says September now.

INGRID: And in September we sit here again, at night?

MAJA: No, there is the renewal! Only... it ran twelve times and said "OK" twelve times, and tonight we were nearly closed.`,
    goal: `Repair the renewal, so that it needs nobody. When cron runs renew.sh, customers must get the new certificate, without any help from you.

You can run it as often as you like:
  sh renew.sh`,
    hints: [
      "What did you have to do by hand just now? The script has to do all of that.",
      "There were two things: the files were in the wrong place, and nginx did not know about them.",
      "Let renew.sh write where nginx reads, or let nginx read where renew.sh writes. Either is good, if both agree.",
      "renew.sh runs in the machine, so it can use docker as you do. Its last step could be  docker exec edge nginx -s reload",
    ],
    async check({ vm, dir }) {
      const wrong = await today(vm);
      if (wrong.length) return { wrong };
      const why = await elsewhen(vm, dir, async at => {
        await at("2026-08-24 04:00:00");
        const run = await vm.exec("cd / && sh /mnt/host/renew.sh");   // as cron does it
        const said = run.code ? ` renew.sh ended with an error: ${(run.err + run.out).trim().split("\n").at(-1).slice(0, 150)}` : "";
        await vm.exec("sleep 1");
        const then = await visit(vm);
        if (then) return `On Monday 24 August at four, cron ran renew.sh. After that, a customer got: ${then}.${said}`;
        await at("2026-11-10 12:00:00"); const later = await visit(vm);
        return later && `On Monday 24 August at four, cron ran renew.sh, and you were asleep. But customers still had the old certificate, and later they got: ${later}.${said}`;
      });
      return why ? { wrong: [why] } : { right: "On Monday 24 August at four, cron ran renew.sh. Customers got the new certificate, and you were asleep." };
    },
  },
  {
    id: "green", title: "Green, but why?",
    message: `INGRID: One thing I do not understand. I look at the dashboard every morning. It was green all the time, also this afternoon! What is it good for, then?

MAJA: It should have told us two weeks ago. And next time, something else will break the renewal.`,
    goal: `Repair dashboard.sh. It should say OK only if customers get a certificate that is good for at least 14 more days, and else something that begins with RED. Also when the website does not answer at all.

  sh dashboard.sh`,
    hints: [
      "Why was it green today? Which certificate did it look at, and which did customers get?",
      "A file says what should be. Only the website says what is. In your first minutes tonight you asked it:  openssl s_client -connect 203.0.113.10:443 -servername www.nordlys.test </dev/null",
      "openssl x509 -checkend SECONDS  says if a certificate is still valid after so many seconds. It can read from a pipe instead of a file. 14 days are 1209600 seconds.",
      "What does your script say when the website is down? Try it:  docker stop edge; sh dashboard.sh; docker start edge  No answer must never be green. If openssl waits for a long time then, put  timeout 10  in front of it.",
    ],
    async check({ vm, dir }) {
      const wrong = await today(vm);
      if (wrong.length) return { wrong };
      const ask = async () => {
        const { out } = await vm.exec("cd / && timeout 60 sh /mnt/host/dashboard.sh"), lines = out.split("\n").map(line => line.trim());
        return lines.some(line => /^RED\b/.test(line)) ? "RED" : lines.some(line => /^OK\b/.test(line)) ? "OK" : "nothing";
      };
      const say = answer => answer === "nothing" ? "neither OK nor RED" : answer;
      await elsewhen(vm, dir, async at => {
        // A certificate of our own, so that the dates do not depend on what the player has done: from 28 June, for 90 days
        const sign = "openssl ecparam -name prime256v1 -genkey -noout -out k && openssl req -new -key k -subj /CN=www.nordlys.test -out r && echo subjectAltName=DNS:www.nordlys.test > e && openssl x509 -req -in r -CA /mnt/host/ca/ca.crt -CAkey /mnt/host/ca/ca.key -days 90 -extfile e -out c";
        const everywhere = `rm -rf /tmp/look && mkdir /tmp/look && cd /tmp/look && ${sign} && for f in $(find /mnt/host/certs -name '*.crt'); do cat c > $f; [ -e \${f%.crt}.key ] && cat k > \${f%.crt}.key; done`;
        await at("2026-06-28 00:00:00"); await vm.mustExec(`${everywhere}; docker exec edge nginx -s reload; sleep 1`);
        const fresh = await ask();
        if (fresh !== "OK") wrong.push(`Customers got a certificate that is good for 90 days, and the dashboard said ${say(fresh)}.`);
        await at("2026-08-27 12:00:00"); const month = await ask();
        if (fresh === "OK" && month !== "OK") wrong.push(`On 27 August the certificate was good for another month, and the dashboard said ${say(month)}.`);
        // The files are new now, but nobody has told nginx
        await at("2026-09-18 12:00:00"); await vm.mustExec(everywhere); const old = await ask();
        if (old !== "RED") wrong.push(`On 18 September, customers got a certificate that ended nine days later, because the renewal had not done all of its work. The dashboard said ${say(old)}.`);
        // Somebody else has the address and no website: refused at once. Without anybody there, openssl can wait for minutes
        await vm.mustExec("docker stop -t 1 edge; docker run -d --name still-up-nobody --network name=internet,ip=203.0.113.10 --entrypoint sleep nginx:alpine 600");
        const down = await ask(); await vm.exec("docker rm -f still-up-nobody");
        if (down !== "RED") wrong.push(`Then the website was down, and the dashboard said ${say(down)}.`);
      });
      return wrong.length ? { wrong } : { right: "It was red when it should be, two weeks ahead, and green when all was well." };
    },
  },
];

export const end = `INGRID: So green means green now. Good night!

What happened: the renewal made a good certificate every Monday, and put it where nobody looked. Nobody had told nginx either. The dashboard looked at the same wrong file, so both agreed with each other, and both were wrong. The one in use was put there by hand in March, and nobody had thought of it since.

To take with you: a job is done when customers have the result, not when the script ends. A check must ask what is really in use, from the side of the customers. It must warn while there is still time. And no answer is never a good answer.`;
