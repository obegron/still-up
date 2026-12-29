// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "hourly", chapter: 8, when: "May",
  title: "It restarts all the time",
  difficulty: 2, minutes: 25, roles: ["operations", "development"],
  learn: "memory: who uses it, who sets the limit, and why a program grows",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-05-19 10:15",
  servers: ["labels"], port: 8300,
  watch: [{ name: "The printer of labels", ask: "http://127.0.0.1:8300/" }],
};
