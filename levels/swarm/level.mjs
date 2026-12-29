// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "swarm", side: true, when: "May",
  title: "It depends on the shore",
  difficulty: 4, minutes: 150, roles: ["operations", "networking", "development"],
  learn: "programs with several addresses, how they find each other in a swarm, answers that are lost on the way, and living on with half of the machines",
  machines: 2, memory: 1024,
  images: ["node:24-alpine"],
  clock: "2027-05-14 07:40",
  wait: "with two machines, a minute or two",
  servers: ["page", "bookings", "seats", "timetable", "directory"], port: 8080, callers: "passengers",
  watch: [["Nes", 1], ["Hamre", 2]].flatMap(([shore, on]) => [{ name: `The page in ${shore}`, ask: "http://127.0.0.1:8080/", on }, { name: `The timetable in ${shore}`, ask: "http://127.0.0.1:8080/timetable", on }]),
};
