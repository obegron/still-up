// Talks to PostgreSQL. No library needed: it is only bytes. Gives the rows, each one a list of texts. Nothing is broken in here
import net from "node:net";

const message = (type, body) => { const head = Buffer.alloc(type ? 5 : 4); if (type) head.write(type); head.writeInt32BE(Buffer.byteLength(body) + 4, type ? 1 : 0); return Buffer.concat([head, Buffer.from(body)]); };
export function query(sql) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(5432, "db"), rows = []; let data = Buffer.alloc(0), asked = false, wrong;
    socket.on("connect", () => socket.write(message("", "\0\x03\0\0user\0postgres\0database\0museum\0\0"))).on("error", reject).on("close", () => reject(new Error("the database has hung up")));
    socket.on("data", part => {
      data = Buffer.concat([data, part]);
      while (data.length >= 5 && data.length > data.readInt32BE(1)) {
        const type = String.fromCharCode(data[0]), length = data.readInt32BE(1), body = data.subarray(5, length + 1); data = data.subarray(length + 1);
        if (type === "E") wrong = new Error(body.toString().split("\0").find(field => field[0] === "M")?.slice(1) ?? "unknown");
        if (type === "D") {
          let at = 2; const row = [];
          for (let i = body.readInt16BE(0); i > 0; i--) { const size = body.readInt32BE(at); at += 4; row.push(size < 0 ? null : body.toString("utf8", at, at + size)); at += Math.max(size, 0); }
          rows.push(row);
        }
        if (type === "Z") { if (!asked) { asked = true; socket.write(message("Q", `${sql}\0`)); } else { socket.end(); if (wrong) reject(wrong); else resolve(rows); } }
        else if (type === "E" && !asked) reject(wrong);
      }
    });
  });
}
