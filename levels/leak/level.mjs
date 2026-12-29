// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "leak", side: true, when: "February",
  title: "It always dies in the afternoon",
  difficulty: 4, minutes: 120, roles: ["development", "operations"],
  learn: "measuring what grows, finding which request leaves what behind, and knowing of the end before it comes",
  images: ["alpine:3.22", "postgres:17-alpine", "nginx:alpine"],
  clock: "2027-02-09 08:50",
  wait: "with a database, a minute or two",
  servers: ["api", "db"], port: 8300, callers: "visitors",
  watch: [{ name: "An article", ask: "http://127.0.0.1:8300/article/7" }, { name: "The search", ask: "'http://127.0.0.1:8300/search?q=lamp'" }],
};
