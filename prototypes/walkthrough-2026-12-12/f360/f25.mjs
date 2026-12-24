import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); 
await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(800);
await shot(p,'f25a.png'); const s = await see(p); console.log(s.text); console.log(s.titled.join('\n')); console.log(s.inputs.join('\n'));
await browser.close();
