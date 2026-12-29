// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "checkout", side: true, when: "February",
  title: "A blog wrote about us",
  difficulty: 5, minutes: 240, roles: ["development", "operations"],
  learn: "several programs that wait for each other, answers that never come, and money and goods that must fit together all the same",
  images: ["alpine:3.22", "postgres:17-alpine", "nginx:alpine"],
  clock: "2027-02-18 02:40",
  wait: "with a database and a crowd, a few minutes",
  servers: ["db", "stock", "payments", "orders", "gateway"], port: 8400, callers: "customers",
  watch: [{ name: "The articles", ask: "http://127.0.0.1:8400/articles" }],
};
