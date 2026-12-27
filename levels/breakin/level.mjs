// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "breakin", side: true, when: "December",
  title: "Somebody was in the flower shop",
  difficulty: 5, minutes: 150, roles: ["security", "operations", "development"],
  learn: "reading what happened from logs, finding all that an intruder left, and closing the door while customers shop",
  images: ["alpine:3.22", "postgres:17-alpine", "nginx:alpine"],
  clock: "2026-12-27 10:04",
  wait: "with a database, a minute or two",
  servers: ["shop", "db"], port: 8300, callers: "customers",
};
