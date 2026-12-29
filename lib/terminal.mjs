// Loaded into tinydock exec by the page (web.mjs): its input and output are pipes there, but shall be a terminal, whose size the
// page tells. In the machine, the shell gets a real one
const { stdin, stdout } = process, [columns, rows] = process.env.STILL_UP_SIZE.split("x").map(Number);
Object.assign(stdin, { isTTY: true, setRawMode() { return this; } }); Object.assign(stdout, { isTTY: true, columns, rows });
process.on("message", size => { Object.assign(stdout, size); stdout.emit("resize"); });
process.channel?.unref();   // it must not keep the program alive
