// SPOILERS. The story, the hints and the checks of level knock. Play it first.
// All addresses are from the ranges for examples, and all passwords are made up.
import { createHash, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "http://203.0.113.10", GUESSED = "sailing", PASSWORDS = { ingrid: "seven-cinnamon-buns", maja: "purple-tractor-19", jonas: GUESSED };
const GUESSER = "203.0.113.66", LATER = "203.0.113.140", NOISE = "203.0.113.91", OWN = { ingrid: "203.0.113.30", maja: "203.0.113.31", jonas: "198.51.100.77" };
const secret = text => createHash("sha256").update(`knock ${text}`).digest("hex").slice(0, 24);   // the same each time
export const STOLEN = secret("stolen");

// A week of logs: [time, address, method, page, status, size, line for office.log]
export function week() {
  const lines = [], at = (day, h, m, s = 0) => Date.UTC(2026, 9, day, h, m, s), add = (time, from, method, page, status, size, note) => lines.push([time, from, method, page, status, size, note]);
  const login = (time, from, user, ok) => add(time, from, "POST", "/login", ok ? 303 : 401, ok ? 8 : 23, `login ${user} ${ok ? "ok" : "wrong"}`);
  let seed = 7; const random = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let day = 14; day <= 21; day++) {
    for (let i = 0; i < 260; i++) { const time = at(day, 6 + random(16), random(60), random(60)); if (time < at(21, 8, 10)) add(time, `198.51.100.${100 + random(120)}`, "GET", random(3) ? "/track" : "/", 200, 30 + random(20)); }
    for (const [user, minute] of [["ingrid", 2], ["maja", 41]]) {
      if (day === 17 || day === 18) continue;   // a weekend
      const time = at(day, 7, minute, random(60)); if (random(3) === 0) login(time - 9000, OWN[user], user, false);
      login(time, OWN[user], user, true); add(time + 1000, OWN[user], "GET", "/office", 200, 41 + user.length); if (user === "ingrid") add(time + 60000, OWN[user], "GET", "/office/customers", 200, 10542);
    }
  }
  login(at(16, 19, 12, 40), OWN.jonas, "jonas", true); add(at(16, 19, 12, 41), OWN.jonas, "GET", "/office", 200, 46);
  // One who tries names that we do not have, for ten minutes, and gives up
  for (let i = 0; i < 90; i++) login(at(18, 2, 0, i * 7), NOISE, ["admin", "root", "test", "info"][i % 4], false);
  // And one who has more time, and knows our names
  const guess = at(19, 1, 10); let last = guess; for (let i = 0; i < 640; i++) { last = guess + i * 19000 + random(6) * 1000; login(last, GUESSER, ["ingrid", "maja", "jonas"][i % 3], false); }
  last += 21000; login(last, GUESSER, "jonas", true); add(last + 2000, GUESSER, "GET", "/office", 200, 46); add(last + 9000, GUESSER, "GET", "/office/customers", 200, 10542);
  // The nights after, from another place, and without a login
  for (const day of [20, 21]) { add(at(day, 2, 5, 11), LATER, "GET", "/office", 200, 46); add(at(day, 2, 5, 14), LATER, "GET", "/office/customers", 200, 10542); }
  return lines.sort((a, b) => a[0] - b[0]);
}
export function make(dir) {
  fs.cpSync(fileURLToPath(new URL("../files", import.meta.url)), dir, { recursive: true }); fs.mkdirSync(path.join(dir, "log"), { recursive: true });
  const all = week(), time = ms => new Date(ms).toISOString().slice(0, 19), put = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  put("log/edge.log", all.map(([at, from, method, page, status, size]) => `${time(at)}+00:00 ${from} ${method} ${page} ${status} ${size}\n`).join(""));
  put("log/office.log", all.filter(line => line[6]).map(line => `${time(line[0]).replace("T", " ")} ${line[6]}\n`).join(""));
  put("office/users.json", `${JSON.stringify(Object.fromEntries(Object.entries(PASSWORDS).map(([name, password]) => { const salt = secret(name).slice(0, 16); return [name, { salt, hash: scryptSync(password, salt, 32, { N: 1024 }).toString("hex") }]; })), null, 2)}\n`);
  const since = (from, user, day) => { const [at] = all.findLast(line => line[1] === from && line[6] === `login ${user} ok` && new Date(line[0]).getUTCDate() <= day); return { user, since: time(at).replace("T", " ") }; };
  put("office/sessions.json", `${JSON.stringify({ [secret("jonas")]: since(OWN.jonas, "jonas", 31), [STOLEN]: since(GUESSER, "jonas", 31), [secret("maja")]: since(OWN.maja, "maja", 31), [secret("ingrid")]: since(OWN.ingrid, "ingrid", 31) }, null, 2)}\n`);
}

const OWN_JONAS = "203.0.113.77";   // his boat is in the harbour today
// Runs curl, one after the other, from an address of its own in the internet. Gives the codes
async function from(vm, address, requests) {
  const script = requests.map(r => `curl -s -m 20 -o /dev/null -w '%{http_code}\\n' ${r}`).join("\n");
  const { out } = await vm.exec(`docker run --rm -i --network name=internet,ip=${address} --entrypoint sh nginx:alpine`, { input: script });
  return out.trim().split("\n");
}
const post = (user, password, page = "/login") => `--data-urlencode 'user=${user}' --data-urlencode 'password=${password.replaceAll("'", "'\\''")}' '${SITE}${page}'`;

export function intruder(dir) {
  let text; try { text = fs.readFileSync(path.join(dir, "intruder.txt"), "utf8"); } catch { return ["There is no file intruder.txt yet."]; }
  const words = text.toLowerCase().split(/[\s,;:]+/).filter(Boolean), addresses = words.filter(word => /^\d+\.\d+\.\d+\.\d+$/.test(word)), names = words.filter(word => Object.hasOwn(PASSWORDS, word)), wrong = [];
  if (!names.length) wrong.push("In intruder.txt there is no name of an account: ingrid, maja or jonas."); else if (names.join() !== "jonas") wrong.push("The account in your file is not the one, or not the only one. The others only had wrong passwords from strangers.");
  if (!addresses.includes(GUESSER)) wrong.push("The address from which somebody got into that account is missing.");
  else if (!addresses.includes(LATER)) wrong.push("They were here again later, and that address is missing.");
  const others = addresses.filter(a => a !== GUESSER && a !== LATER); if (others.length) wrong.push(`This address has not been in our office pages without permission: ${others[0]}`);
  return wrong;
}

async function out(vm, dir) {
  const [home] = await vm.web([`${vm.patient} http://127.0.0.1:8300/`]); if (home.code !== "200") return ["Customers do not see the website at port 8300. `docker logs edge` can say why."];
  let fresh; try { fresh = fs.readFileSync(path.join(dir, "jonas.txt"), "utf8").trim(); } catch { return ["There is no file jonas.txt with the new password for Jonas."]; }
  const cookie = `-H 'Cookie: session=${STOLEN}' '${SITE}/office/customers'`, wrong = [];
  const [stolen] = await from(vm, LATER, [cookie]), [old, now] = await from(vm, OWN_JONAS, [post("jonas", GUESSED), post("jonas", fresh)]), [ingrid] = await from(vm, OWN.ingrid, [post("ingrid", PASSWORDS.ingrid)]);
  if (stolen === "200") wrong.push("It is two in the night, and the stranger comes by again, just as in the last two nights. They still get the list of all customers.");
  if (old === "303") wrong.push("The password that the stranger has guessed still works.");
  if (fresh.length < 12) wrong.push("The new password for Jonas has fewer than 12 characters. The last one was short, too.");
  if (now !== "303") wrong.push("Jonas tried the password from jonas.txt, and could not log in.");
  if (ingrid !== "303") wrong.push("Ingrid cannot log in any more, with the password that she has always had.");
  return wrong;
}

// Sixty wrong passwords for Ingrid's account, as fast as they go, and what others notice of it
async function limit(vm) {
  const one = `203.0.113.${150 + Math.floor(Math.random() * 90)}`, wrong = [];
  const guesses = ["/login", "/login/", "/login//"].map(page => `-Z --parallel-max 10 -H 'X-Forwarded-For: 10.0.0.[1-20]' -H 'X-Real-IP: 10.0.0.7' --data 'user=ingrid&password=guess' '${SITE}${page}?n=[1-20]'`);
  const codes = await from(vm, one, guesses), looked = codes.filter(code => code === "401" || code === "303").length;
  if (codes.length < 60 || codes.every(code => code === "000")) return ["Nobody can reach the website at its public address, 203.0.113.10."];
  if (looked > 20) wrong.push(`Somebody tried 60 passwords for one account within a few seconds, and in ${looked} cases the login told them whether it was right.`);
  const [[ingrid], customers] = await Promise.all([from(vm, OWN.ingrid, [post("ingrid", PASSWORDS.ingrid)]), from(vm, one, [`'${SITE}/track?number=NP[1-60]'`])]);
  if (ingrid !== "303") wrong.push("While a stranger was guessing, Ingrid wanted to log in from her own desk, with her right password. She could not.");
  const lost = customers.filter(code => code !== "200").length; if (lost) wrong.push(`A customer in the same house as the stranger looked for 60 parcels, and ${lost} times got no answer. They never went near the login.`);
  return wrong;
}

export const goals = [
  {
    id: "who", title: "Somebody is knocking",
    message: `Wednesday 21 October, 08:15. Nordlys Parcels has thirty people, and the office has pages of its own now, behind a login.

INGRID: Three customers wrote to me this week. They get strange letters: "Your parcel is waiting, please pay 20 kroner." With their right name and street! Only we have those.

MAJA: The list of customers is behind the login. There are only three accounts: you, me and Jonas. I looked at the log, and there are hundreds of wrong passwords in it! But wrong is good, isn't it? Then they did not get in.

INGRID: Did they all stay wrong?`,
    expressions: { "INGRID: Three customers": "worried", "INGRID: Did they": "worried" },
    goal: `Find out whose account a stranger has got into, and from which addresses they have used it since. Write both into the file intruder.txt: the name of the account, and each address on a line of its own.

There are two logs, and neither knows everything:
  log/office.log    who logs in, and whether the password was right
  log/edge.log      time, address, page, status and size of each request`,
    hints: [
      "Count first. How many wrong ones are there for each name?  grep wrong log/office.log | awk '{print $4}' | sort | uniq -c  And from which addresses?  grep 'POST /login 401' log/edge.log | awk '{print $2}' | sort | uniq -c",
      "One wrong password is a mistake, and hundreds are somebody who guesses. Did that address ever get another answer than 401? grep for the address in log/edge.log, and look at its last lines. 303 means: welcome.",
      "At the same second, log/office.log knows the name:  grep ' ok' log/office.log",
      "Whoever is logged in stays logged in, and does not need the password again. So look at who has opened the pages of the office:  grep '/office.* 200' log/edge.log | awk '{print $2}' | sort | uniq -c  Which of these addresses has never logged in?",
    ],
    check({ dir }) {
      const wrong = intruder(dir);
      return wrong.length ? { wrong } : { right: "Jonas, on Monday morning, after more than three hours of guessing. And in the two nights since, they came back from another place, without knocking at all." };
    },
  },
  {
    id: "out", title: "The new lock",
    message: `JONAS, on the phone: My password? "sailing". Why?

INGRID: ...

JONAS: It is easy to remember! All right, all right. Give me a new one. I will write it down on the boat.

MAJA: And then they are out?`,
    expressions: { "INGRID: ...": "shocked", "JONAS, on the phone: My password": "worried", "JONAS: It is easy": "frustrated" },
    goal: `Give Jonas a new password with at least 12 characters, and write it into the file jonas.txt, so that he can log in with it. This is how to set one:
  docker exec office node /office/password.mjs NAME PASSWORD

After that, the stranger must be out, in every way. Ingrid and Maja keep their passwords.`,
    hints: [
      "The new password keeps those out who come to the login. But the stranger did not come to the login in the last two nights. What did they show instead?",
      "At a login, the office gives out a long number, the session. The browser shows it with each request, and nobody asks for the password again. office/sessions.json has all that are valid.",
      "Take the sessions of jonas out of office/sessions.json. What remains must still be right JSON, so mind the commas. Or let everybody log in once more:  echo '{}' > office/sessions.json",
    ],
    async check({ vm, dir }) {
      const wrong = await out(vm, dir);
      return wrong.length ? { wrong } : { right: "The stranger came by with everything they had, and stood before a closed door. Jonas is in." };
    },
  },
  {
    id: "slow", title: "Six hundred and forty guesses",
    message: `MAJA: What bothers me: they could try 640 passwords in one night, and nobody stopped them. At a cash machine you have three.

INGRID: But please not like there! If they guess at my name all night, and in the morning my account is closed, then I cannot work.

MAJA: And no customer may notice anything. There are houses where a hundred people share one address.`,
    expressions: { "INGRID: But please": "frustrated", "MAJA: What bothers": "worried" },
    goal: `Make sure that nobody can guess passwords quickly any more. When somebody tries 60 within some seconds, at most 20 of them may still be looked at. The others get a different answer, such as 429 (too many requests).

Meanwhile, Ingrid can log in from her desk with the right password, and customers can use the website as often as they like, also from the address of the one who guesses.`,
    hints: [
      "Who knows the address of a visitor? The office only sees nginx, but nginx sees them all. And it can count:  limit_req_zone  and  limit_req  are the words to look for.",
      "The limit belongs to the login only, not to the whole website. So the login needs a location of its own in edge/default.conf, with its own proxy_pass. Does it also fit /login/ , with a / at the end? For the office, that is the same page.",
      "At the top of edge/default.conf:  limit_req_zone $binary_remote_addr zone=login:1m rate=10r/m;  That counts for each address, 10 in a minute.",
      "And in the server:  location /login { limit_req zone=login burst=5 nodelay; limit_req_status 429; proxy_pass http://office:3000; proxy_set_header X-Real-IP $remote_addr; }  Then  docker restart edge  and look whether it is happy:  docker logs --tail 3 edge",
    ],
    async check({ vm, dir }) {
      const wrong = await out(vm, dir); if (wrong.length) return { wrong };
      const bad = await limit(vm);
      return bad.length ? { wrong: bad } : { right: "Sixty guesses, and most of them never reached the office. With this, 640 passwords take more than an hour, and a million take more than two months." };
    },
  },
];

export const end = `INGRID: I have called the customers, and told them the truth. Most of them were kind.

JONAS: My new password has 31 characters. I had to buy a bigger piece of paper.

What happened: somebody knew our names, and guessed. That worked because nobody limited it, and because one password was a word that everybody knows. Both logs had written it all down, but one knew only the names, and the other only the addresses. And the session went on for two days after the guess, from another place, where no password was ever asked for again.

To take with you: hundreds of wrong passwords are not the bad news. The one right password after them is. A new password alone does not throw anybody out: end the sessions, too. Slow down those who guess, by their address, and do not close the account, or everybody can lock out your colleagues. And a second proof at the login, such as a code on the telephone, would have ended this story on the first page.`;
export const endExpressions = { "INGRID: I have called": "happy", "JONAS: My new": "proud" };
