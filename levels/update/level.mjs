// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "update", chapter: 6, when: "April",
  title: "Friday, five to five",
  difficulty: 2, minutes: 20, roles: ["operations", "development"],
  learn: "images and versions, going back, what stands between two programs",
  images: ["nginx:alpine", "node:24-alpine"],
  clock: "2026-04-24 16:40",
  servers: ["edge"], port: 8300,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
