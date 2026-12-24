import { open, st, txt, shot, rclick, drag, clickTitle, type, under, model } from './h.mjs';
import { withFlangeHole, ringX, bar, cmds, rels, find } from './build.mjs';
const { browser, p, errors } = await open('');
await withFlangeHole(p); await st(p, 'holes done');
await p.keyboard.press('Control+s'); await p.waitForTimeout(1200); await shot(p, 'f32-save.png'); await txt(p, 'ctrl+s');
console.log(errors);
globalThis.P = p; globalThis.B = browser;
