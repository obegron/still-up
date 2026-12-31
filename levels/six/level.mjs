// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "six", side: true, night: true, when: "Night",
  title: "Ready for six",
  difficulty: 4, minutes: 120, roles: ["operations", "development", "security"],
  learn: "IPv6: what is really different, and how to find out whether something works, or only seems to",
  images: ["node:24-alpine"],
  clock: "2027-11-11 02:40",
  servers: ["office"], repairedInFiles: true, machines: 2, memory: 768, ipv6: "tcp/7000,tcp/7001,tcp/7009,tcp/7042",
  watch: [["south", 1], ["north", 2]].map(([office, on]) => ({ name: `The counter in the ${office}`, ask: "http://127.0.0.1:8050/status", on })),
};
