import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600);
await p.mouse.click(120,176); await p.waitForTimeout(500); await clickTitle(p,'Take this step out'); await p.waitForTimeout(4000);
await M(p,'one click on trash'); let s=await see(p); console.log(s.text.slice(0,500)); await shot(p,'f57a.png');
// hover the broken row
await p.mouse.move(100,224); await p.waitForTimeout(600); console.log(await p.evaluate(()=>[...document.querySelectorAll('[title]')].filter(e=>/✕/.test(e.textContent)&&e.title).map(e=>e.title.slice(0,200))));
await clickTitle(p,'Close'); await p.waitForTimeout(500); await shot(p,'f57b.png'); console.log((await see(p)).text, (await titles(p)).slice(0,4));
await o.browser.close();
