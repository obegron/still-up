// Plays the levels in VMs, four at the same time: npm run test:vm   or only some: npm run test:vm hello pki
import * as backup from "./play-backup.mjs";
import * as breakin from "./play-breakin.mjs";
import { page } from "./play-page.mjs";
import * as easy from "./play-easy.mjs";
import * as stars from "./play-stars.mjs";
import * as faster from "./play-faster.mjs";
import * as cdn from "./play-cdn.mjs";
import * as checkout from "./play-checkout.mjs";
import * as flaky from "./play-flaky.mjs";
import * as firewall from "./play-firewall.mjs";
import { invoices, invoicesOther } from "./play-invoices.mjs";
import * as k8s from "./play-k8s.mjs";
import { knock, knockOther } from "./play-knock.mjs";
import * as leak from "./play-leak.mjs";
import * as midnight from "./play-midnight.mjs";
import * as small from "./play-small.mjs";
import * as pki from "./play-pki.mjs";
import * as jit from "./play-jit.mjs";
import * as museum from "./play-museum.mjs";
import * as registry from "./play-registry.mjs";
import { rush, rushOther } from "./play-rush.mjs";
import * as swarm from "./play-swarm.mjs";
import { slow, slowOther } from "./play-slow.mjs";
import { version } from "./play-version.mjs";
import { play } from "./player.mjs";

const all = { page, ...easy, ...small, invoices, "invoices-other": invoicesOther, slow, "slow-other": slowOther, version, knock, "knock-other": knockOther, rush, "rush-other": rushOther, "stars-right": stars.right, "stars-other": stars.other, "stars-wrong": stars.wrong, "faster-right": faster.right, "faster-engine": faster.engine, "faster-other": faster.other, "jit-right": jit.right, "jit-other": jit.other, "jit-wrong": jit.wrong, "jit-race": jit.race, "museum-right": museum.right, "museum-other": museum.other, "museum-wrong": museum.wrong, "k8s-right": k8s.right, "k8s-other": k8s.other, "k8s-wrong": k8s.wrong, "swarm-right": swarm.right, "swarm-other": swarm.other, "swarm-wrong": swarm.wrong, "registry-right": registry.right, "registry-other": registry.other, "registry-wrong": registry.wrong, "cdn-right": cdn.right, "cdn-other": cdn.other, "cdn-wrong": cdn.wrong, "checkout-right": checkout.right, "checkout-other": checkout.other, "checkout-timeouts": checkout.timeouts, "checkout-late": checkout.late, "flaky-right": flaky.right, "flaky-other": flaky.other, "flaky-tests": flaky.tests, "flaky-ci": flaky.ci, "flaky-old": flaky.oldCi, "breakin-right": breakin.right, "breakin-other": breakin.other, "breakin-wrong": breakin.wrong, "backup-right": backup.right, "backup-wrong": backup.wrong, "firewall-right": firewall.right, "firewall-other": firewall.other, "firewall-wrong": firewall.wrong, "firewall-later": firewall.later, "leak-right": leak.right, "leak-other": leak.other, "leak-wrong": leak.wrong, "leak-logs": leak.logs, "leak-later": leak.later, "midnight-right": midnight.right, "midnight-wrong": midnight.wrong, "pki-right": pki.right, "pki-later": pki.later, "pki-wrong1": pki.wrong1, "pki-wrong2": pki.wrong2 }, wish = process.argv.slice(2);
await play(Object.fromEntries(Object.entries(all).filter(([name]) => !wish.length || wish.some(w => name.startsWith(w)))));
