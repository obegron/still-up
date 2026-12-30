// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "handover", side: true, night: true, when: "Night",
  title: "Everything is under control",
  difficulty: 4, minutes: 90, roles: ["operations"],
  learn: "to check what you are told, to repair without doing harm, and to leave something behind that others can use without thinking",
  images: ["node:24-alpine", "redis:7-alpine"],
  clock: "2027-11-04 02:10",
  servers: ["queue", "door", "kitchen-1", "kitchen-2"], port: 8040,
  watch: [{ name: "The page for orders", ask: "http://127.0.0.1:8040/" }],
};
