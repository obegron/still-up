// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "faster", side: true, when: "April",
  title: "Twice as fast",
  difficulty: 5, minutes: 150, roles: ["operations", "networking"],
  learn: "the settings of the Linux kernel: what they really do, how one finds the one at fault, and which of them reach a container",
  images: ["python:3.13-alpine", "redis:8-alpine", "nginx:alpine"],
  clock: "2027-04-22 18:05",
  wait: "with a big archive, half a minute",
  servers: ["redis", "web", "boards", "relay"], port: 8300, callers: "spectators",
  repairedInFiles: true,
};
