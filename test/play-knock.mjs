// SPOILERS for level knock
const FILE = "edge/default.conf", ZONE = "limit_req_zone $binary_remote_addr zone=login:1m rate=10r/m;\n\nserver {", LAST = "  location / {";
const place = where => `  location ${where} {\n    limit_req zone=login burst=5 nodelay;\n    limit_req_status 429;\n    proxy_pass http://office:3000;\n    proxy_set_header X-Real-IP $remote_addr;\n  }\n\n${LAST}`;
const begin = p => p.expect("start", ["start", "knock", "--dir", p.dir], 0, /1 of 3: Somebody is knocking/), edge = p => p.sh("docker restart -t 2 edge");
const who = async p => { p.write("intruder.txt", "jonas\n203.0.113.66\n203.0.113.140\n"); await p.expect("who", ["check"], 0, /three hours of guessing.*2 of 3/); };
const PASSWORD = "docker exec office node /office/password.mjs jonas 'wind & waves, 8 knots'; echo 'wind & waves, 8 knots' > jonas.txt";

export async function knock(p) {
  await begin(p); await p.expect("no file", ["check"], 1, /no file intruder/);
  p.write("intruder.txt", "jonas 203.0.113.66 203.0.113.91\n"); await p.expect("the noisy one", ["check"], 1, /here again later.*without permission: 203\.0\.113\.91/);
  p.write("intruder.txt", "ingrid\n203.0.113.66\n203.0.113.140\n"); await p.expect("the wrong account", ["check"], 1, /account in your file is not the one/);
  await who(p);
  await p.expect("nothing done", ["check"], 1, /no file jonas\.txt/);
  await p.sh(PASSWORD); await p.expect("only the password", ["check"], 1, /Not yet\. - It is two in the night, and the stranger comes by again[^-]*$/);
  await p.sh("echo '{}' > office/sessions.json"); await p.expect("out", ["check"], 0, /closed door.*3 of 3/);
  await p.expect("no limit", ["check"], 1, /in 60 cases the login told them/);
  const old = p.read(FILE);
  p.edit(FILE, ["server {", ZONE], [LAST, place("= /login")]); await edge(p); await p.expect("only the exact address", ["check"], 1, /in \d\d cases the login told them/);
  p.write(FILE, old); p.edit(FILE, ["server {", ZONE], [LAST, `  limit_req zone=login burst=5 nodelay;\n${LAST}`]); await edge(p); await p.expect("the whole website", ["check"], 1, /A customer in the same house/);
  p.write(FILE, old); p.edit(FILE, ["server {", ZONE], [LAST, place("/login")]); await edge(p); await p.expect("limit", ["check"], 0, /Level solved/);
}
// The limit is in the program. First, one that closes the account
export async function knockOther(p) {
  await begin(p); await who(p);
  await p.sh(PASSWORD);   // only the sessions of jonas end
  p.write("office/sessions.json", JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(p.read("office/sessions.json"))).filter(([, s]) => s.user !== "jonas"))));
  await p.expect("out", ["check"], 0, /3 of 3/);
  const FORM = 'const form = new URLSearchParams(body), number', by = key => `const form = new URLSearchParams(body), who = ${key}, t = Date.now(), last = (tries.get(who) ?? []).filter(x => t - x < 60000);\n    if (last.length >= 8) return answer(429, "slowly, please");\n    tries.set(who, [...last, t]);\n    const number`;
  p.edit("office/server.mjs", [FORM, by('form.get("user")')], ["http.createServer(", "const tries = new Map();\nhttp.createServer("]); await p.sh("docker restart -t 2 office");
  await p.expect("the account is closed", ["check"], 1, /Ingrid wanted to log in from her own desk.*She could not/);
  p.edit("office/server.mjs", ['who = form.get("user")', 'who = req.headers["x-real-ip"]']); await p.sh("docker restart -t 2 office; sleep 2");
  await p.expect("by address", ["check"], 0, /Level solved/);
}
