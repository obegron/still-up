// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "midnight", chapter: 10, when: "June",
  title: "Everything is green",
  difficulty: 3, minutes: 45, roles: ["operations", "security"],
  learn: "certificates that end, jobs that run by themselves, and what a dashboard really knows",
  images: ["nginx:alpine"],
  clock: "2026-06-28 21:30",
  servers: ["edge"], callers: "customers",
  repairedInFiles: true,
  watch: [{ name: "The website", ask: "--cacert /ca/ca.crt --resolve www.nordlys.test:443:203.0.113.10 https://www.nordlys.test/", from: "customers" }],
};
