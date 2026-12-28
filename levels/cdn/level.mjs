// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "cdn", side: true, when: "March",
  title: "My sister sees something else",
  difficulty: 4, minutes: 180, roles: ["security", "operations", "development"],
  learn: "why two people see different pages, whom one can trust, who was harmed, and a website that needs nobody else",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2027-03-06 09:12",
  servers: ["web1", "web2", "web3", "balancer"], port: 8500, callers: "customers",
};
