// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "knock", chapter: 14, when: "October",
  title: "Somebody is knocking",
  difficulty: 3, minutes: 45, roles: ["security", "operations"],
  learn: "reading two logs together, what a login leaves behind, and slowing down those who guess",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2026-10-21 08:15",
  servers: ["office", "edge"], port: 8300, callers: "customers",
  repairedInFiles: true,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
