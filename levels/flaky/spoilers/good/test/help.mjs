import http from "node:http";

// Asks the shop. Gives the status and the answer
export function call(method, path, body) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port: 3000, method, path, agent: false }, async answer => {
      try { let text = ""; for await (const part of answer) text += part; resolve({ status: answer.statusCode, body: JSON.parse(text) }); } catch (error) { reject(error); }
    });
    request.on("error", reject).end(body && JSON.stringify(body));
  });
}
export const customer = () => `customer-${crypto.randomUUID()}`;
