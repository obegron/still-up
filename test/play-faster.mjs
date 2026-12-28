// SPOILERS for level faster
import { failed } from "./player.mjs";

const CONF = "99-fast.conf", LINES = "door net.ipv4.ip_forward\nmoves vm.overcommit_memory\nboards net.ipv4.ip_local_port_range\nspectators net.netfilter.nf_conntrack_max\n";
const begin = p => p.expect("start", ["start", "faster", "--dir", p.dir], 0, /1 of 3: Twice as fast/), found = async p => { p.write("lines.txt", LINES); await p.expect("lines", ["check"], 0, /Four troubles, four lines.*2 of 3/); };
const without = (p, ...keys) => p.write(CONF, p.read(CONF).split("\n").filter(line => !keys.some(key => line.startsWith(key))).join("\n"));
const says = async (p, what, pattern) => { const { out } = await p.sh("sh evening.sh"); if (!pattern.test(out)) failed(`${p.dir}: ${what}\n${out}`); else console.log(`ok   ${what}`); };

export async function right(p) {
  await begin(p);
  await says(p, "faster-right: the door hides the others", /gives up[^]*\b(4\d|5[01]) of 200[^]*\n.* 0 of 150[^]*door is closed/);
  await p.sh("sysctl -w net.ipv4.ip_forward=1"); await says(p, "faster-right: three more troubles", /has opened[^]*[01] of 2 moves[^]*\b(4\d|5[01]) of 200[^]*(99|100) of 150[^]*: [1-4]\d\d of 600/);
  p.write("lines.txt", LINES.replace("overcommit_memory", "overcommit_ratio").replace("ip_forward", "tcp_tw_reuse")); await p.expect("wrong lines", ["check"], 1, /door: net\.ipv4\.tcp_tw_reuse is not the one.*moves: warm/);
  await found(p);
  await p.expect("only by hand", ["check"], 1, /in the town wanted to open the website/);
  without(p, "net.ipv4.ip_forward"); await p.expect("only the door", ["check"], 1, /could not be entered.*of the 200 boards.*600 people wanted to watch/);
  without(p, "vm.overcommit_memory", "net.ipv4.ip_local", "net.netfilter"); await p.expect("evening", ["check"], 0, /opened with e4.*3 of 3/);
}
export async function engine(p) {
  await begin(p); await found(p); without(p, "net.ipv4.ip_forward", "vm.overcommit_memory", "net.ipv4.ip_local", "net.netfilter"); await p.expect("evening", ["check"], 0, /3 of 3/);
  await p.expect("nothing done", ["check"], 1, /does not take every line.*easier to break in.*engine does not run.*max_map_count \[65530\].*Of the 150 boards of the youth tournament, (99|100) are connected/);
  p.edit(CONF, ["net.ipv4.tcp_tw_recycle", "# "], ["net.core.default_qdisc", "# "], ["net.ipv4.tcp_congestion_control", "# "], ["space = 0", "space = 2"], ["65530", "262144"]);
  await p.expect("the range of the machine", ["check"], 1, /^((?!engine does not run|every line|break in).)*Of the 150 boards of the youth tournament, (99|100) are connected/);
  p.edit("system.sh", ['"40000 40099"', '"20000 60999"']); await p.expect("engine", ["check"], 0, /Level solved/);
}
// Without the file, and with the ordinary values
export async function other(p) {
  await begin(p); await found(p);
  p.write(CONF, "net.ipv4.ip_forward = 1\nvm.overcommit_memory = 1\nnet.ipv4.ip_local_port_range = 20000 60999\nnet.netfilter.nf_conntrack_max = 100000\n"); await p.expect("evening, with other values", ["check"], 0, /3 of 3/);
  await p.sh(`rm ${CONF}`); p.edit("system.sh", [`sysctl -p ${CONF} >/dev/null 2>&1`, "sysctl -w vm.max_map_count=1048576"], [' --sysctl net.ipv4.ip_local_port_range="40000 40099"', ""]);
  await p.expect("engine, without the file", ["check"], 0, /Level solved/);
}
