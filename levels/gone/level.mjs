// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "gone", chapter: 5, when: "April",
  title: "Everything new, everything gone",
  difficulty: 2, minutes: 20, roles: ["operations"],
  learn: "what is in a container, and what stays when it is replaced",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-04-02 11:30",
  servers: ["www"], port: 8300,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
