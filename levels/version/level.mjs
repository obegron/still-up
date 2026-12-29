// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "version", chapter: 12, when: "September",
  title: "Which version was it?",
  difficulty: 2, minutes: 20, roles: ["operations", "development"],
  learn: "what the name of an image promises, and what it does not",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2026-09-03 08:20",
  servers: ["oslo", "bergen"], port: 8301,
  watch: [{ name: "The scale in Oslo", ask: "http://127.0.0.1:8301/?kilos=5" }, { name: "The scale in Bergen", ask: "http://127.0.0.1:8302/?kilos=5" }],
};
