// Gives somebody a new password:    docker exec office node /office/password.mjs NAME PASSWORD
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";

const file = "/office/users.json", [name, password] = process.argv.slice(2), users = JSON.parse(fs.readFileSync(file, "utf8"));
if (!users[name] || !password) { console.error(`usage: password.mjs NAME PASSWORD. There are: ${Object.keys(users).join(", ")}`); process.exit(1); }
const salt = randomBytes(8).toString("hex");
users[name] = { salt, hash: scryptSync(password, salt, 32, { N: 1024 }).toString("hex") };
fs.writeFileSync(file, `${JSON.stringify(users, null, 2)}\n`);
console.log(`${name} has a new password`);
