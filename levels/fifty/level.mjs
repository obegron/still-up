// What everybody may know about this level. The rest is in spoilers/: play first, read later.
export default {
  id: "fifty", side: true, night: true, when: "Night",
  title: "Fifty degrees",
  difficulty: 4, minutes: 150, roles: ["security", "operations", "development"],
  learn: "to stop an attack without stopping the shop, to decide by what was measured, to build an alarm that can be trusted, and to build machines that refuse nonsense",
  images: ["node:24-alpine"],
  clock: "2027-11-18 03:20",
  servers: ["centre", "shop-vik", "shop-hamre", "shop-nes", "alarm", "phone"], port: 8070,
  watch: [{ name: "The centre", ask: "http://127.0.0.1:8070/" }],
};
