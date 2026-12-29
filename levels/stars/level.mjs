// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "stars", side: true, when: "January",
  title: "Counting stars",
  difficulty: 4, minutes: 120, roles: ["operations"],
  learn: "how Linux shares a computer between programs, limits that really hold, and a job that says honestly how it ended",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2027-01-14 09:10",
  servers: ["web"], port: 8300, callers: "visitors",
  repairedInFiles: true,
  watch: [{ name: "The website", ask: "http://127.0.0.1:8300/" }],
};
