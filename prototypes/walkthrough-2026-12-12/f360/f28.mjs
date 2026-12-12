import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); 
await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(800);
await p.mouse.click(120,176); await p.waitForTimeout(600);
await clickTitle(p,'Change the numbers'); await p.waitForTimeout(1200);
await p.keyboard.type('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
await clickTitle(p,'Close'); await p.waitForTimeout(500);
const seen = new Set();
for (let x=670;x<=715;x+=3) for (let y=295;y<=335;y+=3) { const u = JSON.parse(await under(p,x,y)); for (const c of u) if (/\/c@/.test(c.ref)) seen.add(c.ref); }
console.log([...seen]);
await p.mouse.move(690,310); for (let i=0;i<6;i++){ await p.mouse.wheel(0,-200); await p.waitForTimeout(150);} await p.waitForTimeout(800);
await shot(p,'f28a.png');
console.log(await saveAs(p, D+'s7.cad.json','enc7'));
await browser.close();
