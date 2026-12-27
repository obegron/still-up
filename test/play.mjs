// Plays the levels in VMs, all at the same time: npm run test:vm   or only some: npm run test:vm hello pki
import * as easy from "./play-easy.mjs";
import * as pki from "./play-pki.mjs";
import { play } from "./player.mjs";

const all = { ...easy, "pki-right": pki.right, "pki-later": pki.later, "pki-wrong1": pki.wrong1, "pki-wrong2": pki.wrong2 }, wish = process.argv.slice(2);
await play(Object.fromEntries(Object.entries(all).filter(([name]) => !wish.length || wish.some(w => name.startsWith(w)))));
