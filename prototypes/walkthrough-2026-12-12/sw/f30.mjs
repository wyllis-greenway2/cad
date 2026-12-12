import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { flangeHole, ringX, bar, cmds, rels, find } from './build.mjs';
const { browser, p, errors } = await open('');
console.log(await flangeHole(p)); await st(p, 'disc sel'); await bar(p, 'disc'); await shot(p, 'f30-sel.png');
await type(p, '-6'); await p.waitForTimeout(700); await shot(p, 'f30-typed.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(3500); await st(p, 'cut'); await bar(p, 'cut'); await shot(p, 'f30-cut.png');
console.log((await cmds(p)).slice(-250));
console.log(errors); await browser.close();
