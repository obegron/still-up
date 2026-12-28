// SPOILERS for level stars
const begin = p => p.expect("start", ["start", "stars", "--dir", p.dir], 0, /1 of 3: Counting stars/);
// With groups, as the hints say. Parts of it can be left out
const groups = ({ cpu = "30000 100000", group = true, kill = true, honest = true, tidy = true, strict = true, inside = true } = {}) => `#!/bin/sh
cd "$(dirname "$0")" || exit 1
G=/sys/fs/cgroup/night
refused() { ${strict ? 'echo "failed: the kernel did not take a limit"; exit 1' : ":"}; }
empty() { echo 1 > $G/cgroup.kill; until grep -q 'populated 0' $G/cgroup.events; do sleep 0.2; done; }
${tidy ? "if [ -d $G ]; then { empty && rmdir $G; } || refused; fi\nmkdir $G || refused" : "mkdir -p $G"}
echo "+cpu +memory +pids" > /sys/fs/cgroup/cgroup.subtree_control || refused
echo "${cpu}" > $G/cpu.max || refused
echo 200M > $G/memory.max || refused
${group ? "echo 1 > $G/memory.oom.group || refused\n" : ""}echo 40 > $G/pids.max || refused
${inside ? `sh -c 'echo $$ > /sys/fs/cgroup/night/cgroup.procs || ${strict ? "exit 1" : ":"}; exec sh night.sh "$1"' night "$1" &\nwait $!` : 'sh night.sh "$1" &\nsleep 1; echo $! > $G/cgroup.procs; wait $!'}
code=$?
${kill ? "empty" : ""}
${honest ? `if [ "$(sed -n 's/^oom_kill //p' $G/memory.events)" -gt 0 ]; then echo "stopped: too much memory"; exit 9; fi
[ $code = 0 ] || { echo "failed with exit code $code"; exit $code; }
` : ""}echo "finished"
`;

export async function right(p) {
  await begin(p);
  await p.expect("nothing done", ["check"], 1, /the processor was busy for \d+ % of the time/);
  p.write("limits.sh", groups({ inside: false })); await p.expect("too late into the group", ["check"], 1, /the processor was busy for \d+ % of the time/);
  p.write("limits.sh", groups({ group: false, kill: false, honest: false })); await p.expect("clear", ["check"], 0, /four tickets.*2 of 3/);
  await p.expect("left behind", ["check"], 1, /After the meteor night, limits\.sh was at its end, and (one process|\d+ processes) of the night job still there/);
  p.write("limits.sh", groups({ honest: false })); await p.expect("damaged", ["check"], 0, /has not even looked up.*3 of 3/);
  await p.expect("always finished", ["check"], 1, /After the damaged pictures.*exit code 0.*"finished".*After the cloudy night.*Of the meteor night/);
  p.write("limits.sh", groups()); await p.expect("honest", ["check"], 0, /Level solved/);
}
// The same with a container instead of a group of one's own
export async function other(p) {
  await begin(p);
  p.write("limits.sh", `#!/bin/sh
cd "$(dirname "$0")" || exit 1
docker rm -f night >/dev/null 2>&1
docker run --name night --cpus 0.3 --memory 200m --memory-swap 200m --pids-limit 40 -v "$PWD:/night" node:24-alpine sh /night/night.sh "$1"
code=$?
memory=$(docker inspect -f '{{.State.OOMKilled}}' night); docker rm -f night >/dev/null
[ "$memory" = false ] || { echo "stopped: too much memory"; exit 9; }
[ $code = 0 ] || { echo "failed with exit code $code"; exit 1; }
echo "finished"
`);
  await p.expect("clear", ["check"], 0, /2 of 3/); await p.expect("damaged", ["check"], 0, /3 of 3/); await p.expect("honest", ["check"], 0, /Level solved/);
}
export async function wrong(p) {
  await begin(p);
  p.edit("night.sh", ["wait $all", "wait"]); await p.expect("changed the job", ["check"], 1, /night\.sh has changed/); p.edit("night.sh", ["wait\n", "wait $all\n"]);
  p.write("limits.sh", '#!/bin/sh\necho "finished"\n'); await p.expect("does nothing", ["check"], 1, /in stars\.txt. It is not/);
  const cpu = groups({ honest: false }).replace(/^echo 200M.*\n/m, "").replace(/^echo 1 > \$G\/memory.*\n/m, "");
  p.write("limits.sh", cpu); await p.expect("only the processor", ["check"], 0, /2 of 3/);
  await p.expect("no memory limit", ["check"], 1, /the website fell over/);
  p.write("limits.sh", groups()); await p.expect("damaged", ["check"], 0, /3 of 3/);
  p.write("limits.sh", groups().replace(/^echo 40.*\n/m, "")); await p.expect("many processes", ["check"], 1, /the night job had \d+ processes at the same time/);
  p.write("limits.sh", groups({ tidy: false })); await p.expect("counts from yesterday", ["check"], 1, /After the cloudy night/);
  p.write("limits.sh", groups({ strict: false })); await p.expect("goes on without limits", ["check"], 1, /no limit could be set/);
}
