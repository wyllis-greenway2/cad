import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s5.cad.json'); 
await p.mouse.click(711,399); await p.waitForTimeout(400);
await rclick(p,900,300); await p.waitForTimeout(500); await clickTitle(p,'Shape'); await clickTitle(p,'Fabricate'); await clickTitle(p,'Fastener tool'); await p.waitForTimeout(1000);
await M(p,'fastener'); await shot(p,'f21a.png'); const s = await see(p); console.log(s.text); console.log(s.titled.join('\n')); console.log(s.inputs.join('\n'));
await browser.close();
