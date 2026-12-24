import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s6.cad.json'); await zoomOut(p,4);
await p.keyboard.press('x'); await p.waitForTimeout(1500);
let m = await model(p); console.log(JSON.stringify(m.camera)); await shot(p,'f41a.png');
console.log(await under(p,700,450), await under(p,750,480));
await o.browser.close();
