// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "museum", side: true, when: "One night",
  title: "Perfectly Good Computers",
  difficulty: 3, minutes: 90, roles: ["development", "operations"],
  learn: "how a computer writes down what time it is, what the same number means to two programs, and how to repair what one bad night has written",
  images: ["node:24-alpine", "postgres:17-alpine"],
  clock: "2038-01-18 19:55",
  servers: ["museum", "db"], port: 8086, callers: "visitors",
  watch: [{ name: "The board", ask: "http://127.0.0.1:8086/" }],
};
