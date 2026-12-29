// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "bob", chapter: 7, when: "May",
  title: "Who is Bob?",
  difficulty: 2, minutes: 20, roles: ["operations", "network"],
  learn: "how programs find each other: names and networks",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2026-05-06 09:10",
  servers: ["web", "prices"], port: 8300,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
