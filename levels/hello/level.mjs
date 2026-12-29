// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "hello", chapter: 1, when: "February",
  title: "Nobody answers",
  difficulty: 1, minutes: 10, roles: ["operations"],
  learn: "which containers run, what they said last, starting them",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-02-02 03:10",
  servers: ["www"], port: 8300,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
