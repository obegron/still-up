// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "jit", side: true, when: "Some day",
  title: "Just in Time",
  difficulty: 4, minutes: 150, roles: ["development", "operations"],
  learn: "what a program should keep in its head, when it should forget, and why somebody who is too busy to learn stays busy",
  images: ["node:24-alpine", "redis:7-alpine"],
  clock: "2027-09-06 08:50",
  servers: ["office", "jit", "translator", "redis"], port: 8020, callers: "customers",
  watch: [{ name: "The menu of the café", ask: "http://127.0.0.1:8020/text/17" }],
};
