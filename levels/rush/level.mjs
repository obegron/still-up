// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "rush", chapter: 15, when: "November",
  title: "Ten o'clock",
  difficulty: 4, minutes: 90, roles: ["development", "operations"],
  learn: "many people at once: what to remember, whom to let wait, and an order that counts only once",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2026-11-18 14:00",
  servers: ["organiser", "tickets", "edge"], port: 8300, callers: "customers",
  repairedInFiles: true,
  watch: [{ name: "The tickets", ask: "http://127.0.0.1:8300/tour" }],
};
