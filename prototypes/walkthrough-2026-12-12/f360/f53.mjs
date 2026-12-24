import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600);
await p.mouse.dblclick(80,320); await p.waitForTimeout(700);
console.log(await p.evaluate(()=>{const a=document.activeElement; return a.tagName+' '+(a.isContentEditable)+' '+(a.textContent||a.value||'').slice(0,40)}));
await p.keyboard.press('Control+a'); await p.keyboard.type('Boss'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
let s = await see(p); console.log(s.text.slice(0,400)); await M(p,'renamed?'); await shot(p,'f53a.png');
// delete the fillet step
await p.mouse.click(120,224); await p.waitForTimeout(500); await clickTitle(p,'Take this step out'); await p.waitForTimeout(900);
s = await see(p); console.log('trash1:', (await model(p)).message, '|', s.text.slice(0,300)); await shot(p,'f53b.png');
const t = (await titles(p)).filter(x=>/Take|again|delete/i.test(x)); console.log(t);
if (t.length) { const m=t[0].match(/@(\d+),(\d+)/); await p.mouse.click(+m[1],+m[2]); await p.waitForTimeout(3500); }
await M(p,'after trash'); s = await see(p); console.log(s.text.slice(0,400)); await shot(p,'f53c.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await M(p,'undo');
console.log(o.errors);
await o.browser.close();
