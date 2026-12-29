// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "settings", chapter: 3, when: "March",
  title: "Where are my settings?",
  difficulty: 1, minutes: 15, roles: ["operations", "security"],
  learn: "who may read a file, and as whom a program runs",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2026-03-02 08:45",
  servers: ["www"], port: 8300,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
