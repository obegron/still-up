// The virtual machine, or several that are one Docker swarm, by way of the tinydock command.
import { spawn } from "node:child_process";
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

// Kubernetes takes minutes to start for the first time, and then seconds: tinydock keeps it as a snapshot, one for each size
const K3S = ["--type", "k3s"], size = ({ machines, memory }) => ["cluster", ...K3S, "--nodes", String(machines), "--mem", String(memory), "--prepare"];
export const isPrepared = async lvl => (await tinydock([...size(lvl), "--dry-run"])).code === 0;
export const prepare = lvl => must(size(lvl));
// The images for pods, on all machines. Those of Docker are not in Kubernetes
export const podImages = images => must(["cluster", "pull", ...images, "--vm", name]);

// Gives the port of the VM's Docker, which is any free one. Several machines have the same folder and the same clock,
// checkpoint and end. The first one manages the swarm
export async function start(folder, note, { machines = 1, memory, kubernetes, ipv6 } = {}) {
  const out = await must([...machines > 1 ? ["cluster", "--nodes", String(machines), ...kubernetes ? [...K3S, "--ingress-port", "0"] : [], ...ipv6 ? ["--ipv6-peers", ipv6] : []] : [], ...memory ? ["--mem", String(memory)] : [], "--detach", "--name", name, "--port", "0", "--network", "public", "--share", folder], { note });
  // On a very busy computer, the database of Kubernetes can take too long. Then Kubernetes ends, and counts on somebody who starts it again
  if (kubernetes) await Promise.all(Array.from({ length: machines }, (_, i) => mustExec("docker update --restart unless-stopped $(docker ps -aq --filter name=k3s-)", { on: i + 1 })));
  return Number(out.match(/DOCKER_HOST=tcp:\/\/[^:]+:(\d+)/)[1]);
}
// By way of Docker's API, tinydock downloads on this computer, which is faster than in the VM. Official images come from
// another registry when Docker Hub is at its limit
export async function pull(port, image) {
  const [name, tag] = image.split(":"), answer = await fetch(`http://127.0.0.1:${port}/images/create?fromImage=${name}&tag=${tag}`, { method: "POST" });
  const last = (await answer.text()).trim().split("\n").at(-1);
  if (!answer.ok || /"error"/.test(last)) throw new Problem(`Could not download the image ${image}. Is there internet?\n  ${last.slice(0, 300)}`);
}
// `on` is the number of the machine, where a level has several. Without it, it is the first one
const inside = ({ on } = {}) => ["exec", "--vm", on ? `${name}/${on}` : name, "--cwd", "/mnt/host"];
export const exec = (command, options) => tinydock([...inside(options), command], options);
export const mustExec = (command, options) => must([...inside(options), command], options);
export const shell = on => tinydock(inside({ on }), { inherit: true });
// One command of the player
export const run = (command, on) => tinydock([...inside({ on }), command], { inherit: true });
// A script that goes on, as a child process. In the list of processes it has only its name
export function follow(name, script, { on } = {}) {
  const env = { ...process.env }; delete env.DOCKER_HOST;
  const child = spawn(process.execPath, [program(), ...inside({ on }), "sh", "-s", name], { env, stdio: ["pipe", "pipe", "ignore"] });
  child.stdin.on("error", () => {}).end(script); return child;
}
// The same as shell for a page: a stream of what the terminal shows, which takes the keys, with resize() and destroy()
export const terminal = async ({ on, columns, rows }) => (await import("tinydock")).openTerminal({ vm: on ? `${name}/${on}` : name, cwd: "/mnt/host", columns, rows });
// A machine that is suddenly gone, and comes back as it was
export const freeze = on => must(["pause", "--vm", `${name}/${on}`]);
export const thaw = on => must(["resume", "--vm", `${name}/${on}`]);
export const clock = time => must(["clock", "--vm", name, time]);
export const wait = async names => (await tinydock(["wait", "--vm", name, "--timeout", "60s", ...names])).code === 0;
export const checkpoint = () => must(["checkpoint", "--vm", name]);
export const reset = () => must(["reset", "--vm", name, "--clock"]);   // in the story, it is as late as at the beginning
export const stop = () => must(["stop", name]);

// Before the first request of a check: a program that has just been started again gets time to begin. How much is
// counted in the time that the machine has nothing to do, and not in seconds: a slow computer is still busy with starting it,
// and when a quick one has been idle for five seconds, nobody will answer any more. Some programs wait themselves when they
// begin: for them, patientFor(20) allows 20 idle seconds.
export const patientFor = seconds => `#patient ${seconds} `, patient = patientFor(5);
export const PATIENTLY = `idle() { awk '/^cpu /{print $5}' /proc/stat; }
patiently() {   # the idle seconds, and then a curl that ends with a line "#### code 200"
  most=$(($1*100)); shift; begin=$(idle); tries=0
  while "$@" >/tmp/answer; code=$(sed -n 's/^#### code //p' /tmp/answer | tail -n 1); case $code in ''|000|408|429|50[0234]) ;; *) false ;; esac; do
    tries=$((tries+1)); [ $tries -lt 90 ] && [ $(($(idle)-begin)) -lt $most ] || break
    sleep 1
  done
  cat /tmp/answer
}
`;

// Until something answers at a port, seen from inside the machine: on this computer the port can belong to another program.
// Not localhost: that is IPv6 first, and a swarm takes such a connection and never answers
export async function answers(port) {
  const script = `for i in $(seq 60); do curl -s -m 5 -o /dev/null http://127.0.0.1:${port}/ && exit 0; sleep 1; done; exit 1`;
  return (await exec("docker run --rm -i --network host --entrypoint sh nginx:alpine", { input: script })).code === 0;
}
// Asks for web pages from inside the machine, one after the other. Each request is what curl gets, for the shell.
// One that stands for many, such as http://x/?[1-300], gives its last answer.
export async function web(requests) {
  const script = PATIENTLY + requests.map(request => {
    const [marker = "", seconds] = /^#patient (\d+) /.exec(request) ?? [];
    return `echo '#### next'\n${marker && `patiently ${seconds} `}curl -sS -m 30 -w '\n#### code %{http_code}\n' ${request.slice(marker.length)}\n`;
  }).join("");
  const { out } = await exec("docker run --rm -i --network host --entrypoint sh nginx:alpine", { input: script });
  const parts = out.split("#### next\n").slice(1);
  return requests.map((_, i) => {
    const [body = "", code = "000"] = (parts[i] ?? "").split(/\n#### code (\d+)\n/).slice(-3);
    return { body, code };
  });
}
