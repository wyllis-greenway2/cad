import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact, load } from './h.mjs';
import { top, rels } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw-verify/holes1.cad.json'); await st(p, 'loaded'); await cam(p, 'cam'); await shot(p, 'v6-loaded.png');
// open history, find Sketch 4 row and its pencil
await clickExact(p, 'History'); await w(p, 800); await shot(p, 'v6-hist.png');
const rows = await p.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /^(Sketch \d|Extrude|Body \d|Fillet)/.test(e.textContent.trim())).map(e => { const r = e.getBoundingClientRect(); return e.textContent.trim() + '@' + Math.round(r.x) + ',' + Math.round(r.y + r.height / 2); }));
console.log(rows.join(' ; '));
console.log(errors); await browser.close();
