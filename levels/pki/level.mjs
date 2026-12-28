// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "pki", chapter: 14, when: "December",
  title: "It can't be us, we require certificates",
  difficulty: 4, minutes: 90, roles: ["security", "network"],
  learn: "nginx, TLS certificates, reading logs",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-12-27 22:41",
  servers: ["www", "partner-api", "edge"], callers: "partners",
  repairedInFiles: true,   // a new machine with the player's files is as far as the old one was
};
