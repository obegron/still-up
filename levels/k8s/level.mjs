// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "k8s", side: true, when: "June",
  title: "Green everywhere",
  difficulty: 5, minutes: 240, roles: ["operations", "development"],
  learn: "Kubernetes: which pods a service asks, what one pod can do to all the others, releases without a gap, and taking a machine out",
  machines: 2, memory: 2048, kubernetes: true,
  images: ["node:24-alpine"],
  clock: "2027-06-11 16:40",
  wait: "Kubernetes takes its time, two or three minutes",
  servers: ["site", "board", "redis"], port: 30080, callers: "visitors",
  watch: [1, 2].map(on => ({ name: `The cinema, by way of machine ${on}`, ask: "http://127.0.0.1:30080/", on })),
};
