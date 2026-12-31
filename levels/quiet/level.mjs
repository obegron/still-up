// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "quiet", side: true, night: true, when: "Night",
  title: "A quiet night",
  difficulty: 5, minutes: 180, roles: ["operations", "development"],
  learn: "to find out what a red lamp means before you touch anything, to see what no lamp shows, and to write a change that knows when not to happen",
  images: ["node:24-alpine"],
  clock: "2027-11-24 21:00",
  wait: "and a whole evening goes by, a minute or two",
  servers: ["board", "copy", "keys", "pump", "fog", "light", "radio", "water"], port: 8060,
  watch: [{ name: "The board", ask: "http://127.0.0.1:8060/" }],
};
