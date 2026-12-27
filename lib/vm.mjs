// The virtual machine, by way of the tinydock command.
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { Problem } from "./text.mjs";

export const name = process.env.STILL_UP_VM || "still-up";
const program = () => {
  try { return fileURLToPath(new URL("../bin/tinydock.mjs", import.meta.resolve("tinydock"))); }
  catch { throw new Problem("tinydock is missing. Install still-up again."); }
};

// Runs tinydock. `input` goes to its stdin, `note` gets each line of its messages.
function tinydock(args, { input, note, inherit } = {}) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }; delete env.DOCKER_HOST;
    const child = spawn(process.execPath, [program(), ...args], { env, stdio: inherit ? "inherit" : "pipe" });
    let out = "", err = "";
    child.on("error", reject);
    if (!inherit) {
      child.stdout.setEncoding("utf8").on("data", text => out += text);
      child.stderr.setEncoding("utf8").on("data", text => { err += text; if (note) text.split("\n").filter(Boolean).forEach(note); });
      child.stdin.on("error", () => {}).end(input ?? "");
    }
    child.on("close", code => resolve({ code: code ?? 1, out, err }));
  });
}
async function must(args, options) {
  const result = await tinydock(args, options);
  if (result.code) throw new Problem(`This did not work: tinydock ${args.join(" ").slice(0, 200)}\n${(result.err || result.out).trim().split("\n").slice(-8).map(line => "  " + line).join("\n")}`);
  return result.out;
}

export const running = async () => JSON.parse(await must(["list", "--json"]) || "[]").some(vm => vm.name === name);

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer().on("error", reject).listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => resolve(port)); });
});

export async function start(folder, note) {
  for (let attempt = 1; ; attempt++) {
    const port = await freePort();
    try { await must(["--detach", "--name", name, "--port", String(port), "--network", "public", "--share", folder], { note }); return port; }
    catch (error) { if (attempt === 3 || !/EADDRINUSE/.test(error.message)) throw error; }   // somebody was faster
  }
}
// By way of Docker's API, tinydock downloads on this computer, which is faster than in the VM.
// Docker Hub lets an address without an account download only so often. The others have the same official images.
const SOURCES = (process.env.STILL_UP_SOURCES ?? ",public.ecr.aws/docker/library/,mirror.gcr.io/library/").split(",");
export async function pull(port, image) {
  const [name, tag] = image.split(":"), docker = `http://127.0.0.1:${port}/images`, problems = [];
  for (const source of SOURCES) {
    const from = source + name, answer = await fetch(`${docker}/create?fromImage=${from}&tag=${tag}`, { method: "POST" });
    const last = (await answer.text()).trim().split("\n").at(-1);
    if (!answer.ok || /"error"/.test(last)) { problems.push(`  ${from}: ${last.slice(0, 200)}`); continue; }
    if (source) {
      const tagged = await fetch(`${docker}/${from}:${tag}/tag?repo=${name}&tag=${tag}`, { method: "POST" });
      if (!tagged.ok) { problems.push(`  ${from}: ${await tagged.text()}`); continue; }
      await fetch(`${docker}/${from}:${tag}`, { method: "DELETE" });   // only its long name
    }
    return;
  }
  throw new Problem(`Could not download the image ${image}. Is there internet?\n${problems.join("\n")}`);
}
export const exec = (command, options) => tinydock(["exec", "--vm", name, "--cwd", "/mnt/host", command], options);
export const mustExec = (command, options) => must(["exec", "--vm", name, "--cwd", "/mnt/host", command], options);
export const shell = () => tinydock(["exec", "--vm", name, "--cwd", "/mnt/host"], { inherit: true });
export const clock = time => must(["clock", "--vm", name, time]);
export const wait = async names => (await tinydock(["wait", "--vm", name, "--timeout", "60s", ...names])).code === 0;
export async function checkpoint() {
  // tinydock 0.35.1 gives up when another program takes a published port at this very moment
  try { return await must(["checkpoint", "--vm", name]); }
  catch (error) { if (!/EADDRINUSE/.test(error.message)) throw error; return must(["checkpoint", "--vm", name]); }
}
export const reset = () => must(["reset", "--vm", name]);
export const stop = () => must(["stop", name]);

// For the first request of a check: a program that has just been started again gets a few seconds
export const patient = "--retry 5 --retry-delay 1 --retry-all-errors";

// Until something answers at a port, seen from inside the machine: on this computer the port can belong to another program
export async function answers(port) {
  const script = `for i in $(seq 60); do curl -s -m 5 -o /dev/null http://localhost:${port}/ && exit 0; sleep 1; done; exit 1`;
  return (await exec("docker run --rm -i --network host --entrypoint sh nginx:alpine", { input: script })).code === 0;
}
// Asks for web pages from inside the machine, one after the other. Each request is what curl gets, for the shell.
// One that stands for many, such as http://x/?[1-300], gives its last answer.
export async function web(requests) {
  const script = requests.map(request => `echo '#### next'\ncurl -sS -m 30 -w '\n#### code %{http_code}\n' ${request}\n`).join("");
  const { out } = await exec("docker run --rm -i --network host --entrypoint sh nginx:alpine", { input: script });
  const parts = out.split("#### next\n").slice(1);
  return requests.map((_, i) => {
    const [body = "", code = "000"] = (parts[i] ?? "").split(/\n#### code (\d+)\n/).slice(-3);
    return { body, code };
  });
}
