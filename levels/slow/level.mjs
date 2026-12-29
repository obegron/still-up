// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "slow", chapter: 11, when: "August",
  title: "Slow since Tuesday",
  difficulty: 3, minutes: 35, roles: ["development", "operations"],
  learn: "how a database finds things, how to see what it does, and why many small questions are slow",
  images: ["alpine:3.22", "postgres:17-alpine", "nginx:alpine"],
  clock: "2026-08-20 10:30",
  wait: "with a database, a minute or two",
  servers: ["web", "db"], port: 8300, callers: "customers",
  watch: [{ name: "A parcel", ask: "http://127.0.0.1:8300/parcel/np-000123" }, { name: "The list of a van", ask: "http://127.0.0.1:8300/van/7" }],
};
