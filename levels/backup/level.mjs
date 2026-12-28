// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "backup", chapter: 12, when: "September",
  title: "The backup says OK",
  difficulty: 3, minutes: 45, roles: ["operations", "development"],
  learn: "getting data back into a database that is in use, and backups that deserve the name",
  images: ["postgres:17-alpine"],
  clock: "2026-09-15 14:02",
  wait: "with a database, half a minute",
  servers: ["db"], callers: "customers",
};
