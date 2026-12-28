// SPOILERS for level version
import { failed } from "./player.mjs";

const begin = p => p.expect("start", ["start", "version", "--dir", p.dir], 0, /1 of 2: Two prices/), KEEP = "docker tag $(docker inspect -f '{{.Image}}' bergen) vekt/scale:4.1.0";
export async function version(p) {
  await begin(p);
  const { out } = await p.sh("docker ps --format '{{.Names}} {{.Image}} {{.Status}}'");
  if (!/^bergen [0-9a-f]{12} Up 2 months/m.test(out) || !/^oslo vekt\/scale:latest Up/m.test(out)) failed(`version: docker ps does not show it\n${out}`);
  await p.expect("nothing done", ["check"], 1, /^((?!Bergen says).)*Not yet\. - The scale in Oslo says: "0\.4 kilos: 68 kroner"\. The list on the wall says 57\. $/);
  await p.sh("sh system.sh"); await p.expect("both new", ["check"], 1, /in Oslo says.*in Bergen says(?!.*Only a reset)/);
  await p.sh("docker image prune -f"); await p.expect("thrown away", ["check"], 1, /Only a reset helps/);
  await p.expect("reset", ["reset"], 0, /Going back/);
  await p.sh(KEEP); await p.sh("docker tag vekt/scale:4.1.0 vekt/scale:latest; sh system.sh oslo");
  await p.expect("the label moved back", ["check"], 0, /89 in Bergen.*2 of 2/);
  await p.expect("still latest", ["check"], 1, /a bit too cheap.*in Oslo says: "0\.4 kilos: 1 kroner".*in Bergen says/);
  p.edit("system.sh", ["vekt/scale:latest", "vekt/scale:4.1.0"]);
  await p.expect("a name that stays", ["check"], 0, /did not care.*Level solved/);
}
