// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "registry", side: true, when: "April",
  title: "Release day",
  difficulty: 5, minutes: 240, roles: ["operations", "development"],
  learn: "a small swarm of three machines, why the same name is not the same program, releases that nobody notices, and a registry that does not need itself",
  machines: 3, memory: 1024,
  images: ["node:24-alpine", "registry:2"],
  clock: "2027-04-09 16:00",
  wait: "with three machines and a slow line, five minutes",
  servers: ["registry", "line", "site"], port: 8080, callers: "passengers",
  watch: [1, 2, 3].map(on => ({ name: `The timetable on machine ${on}`, ask: "http://127.0.0.1:8080/", on })),
};
