// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "office", chapter: 2, when: "February",
  title: "It works in the office",
  difficulty: 1, minutes: 15, roles: ["operations", "network"],
  learn: "who can reach a program, and who cannot",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-02-19 09:20",
  servers: ["www"], callers: "customers",
  watch: [{ name: "The website, for a customer", ask: "http://203.0.113.1/", from: "outside" }],
};
