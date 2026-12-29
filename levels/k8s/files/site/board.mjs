// The neon sign above the entrance. It asks our own website every 20 seconds what is on
import http from "node:http";

setInterval(() => {
  http.get({ host: "site", port: 80, path: "/", timeout: 10000, agent: false }, res => {
    let text = ""; res.setEncoding("utf8").on("data", part => text += part).on("end", () => console.log(res.statusCode, text.trim()));
  }).on("timeout", function () { this.destroy(new Error("no answer for 10 seconds")); }).on("error", error => console.log("the sign stays dark:", error.message));
}, 20000);
