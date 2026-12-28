// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "flaky", side: true, when: "February",
  title: "Just run it again",
  difficulty: 5, minutes: 180, roles: ["development", "operations"],
  learn: "faults that show only now and then: how to make them happen on purpose, whether the test or the program is wrong, and tests that one can believe",
  images: ["node:24-alpine", "nginx:alpine"],
  clock: "2027-02-12 16:40",
  servers: ["shop"], port: 8300, callers: "customers",
  repairedInFiles: true,
};
