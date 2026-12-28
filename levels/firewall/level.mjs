// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "firewall", side: true, when: "March",
  title: "The wall with holes",
  difficulty: 5, minutes: 150, roles: ["networking", "security", "operations"],
  learn: "how a packet travels through Linux and Docker, looking at a server from outside, and changing a firewall without locking yourself out",
  images: ["redis:8-alpine"],
  clock: "2027-03-16 13:20",
  servers: ["playlist"],
};
