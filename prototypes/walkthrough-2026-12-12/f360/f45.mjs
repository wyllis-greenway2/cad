import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s9.cad.json'); 
await p.keyboard.press('z'); await p.waitForTimeout(1200); if ((await model(p)).camera.el<0) { await p.keyboard.press('z'); await p.waitForTimeout(1200); }
const cm=(await model(p)).camera; const k=1427/cm.dist; const X0=700-cm.target[0]*k, Y0=450+cm.target[1]*k;
const S=(x,y)=>[X0+x*k, Y0-y*k];
await p.mouse.click(300,700); await p.waitForTimeout(300);
await p.keyboard.press('r'); await p.waitForTimeout(800);
let [a,b]=S(0,-60); await p.mouse.move(a-5,b+5); await p.mouse.move(a,b,{steps:3}); await p.waitForTimeout(300); console.log(JSON.stringify((await model(p)).tool)); await p.mouse.click(a,b); await p.waitForTimeout(400);
await p.mouse.move(a+150,b-100,{steps:4}); await p.waitForTimeout(300);
await p.keyboard.type('70'); await p.keyboard.press('Tab'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'rect2');
console.log(await p.evaluate(()=>{const out=[]; const walk=(c)=>{ if(c.type==='batch') c.commands.forEach(walk); else if(c.type==='addPart'&&c.part.kind==='corner') out.push(c.part.at.map(v=>+v.toFixed(2))); }; window.__cad.snapshot().project.commands.slice(23).forEach(walk); return JSON.stringify(out)}));
await p.keyboard.press('e'); await p.waitForTimeout(600); await p.keyboard.type('2'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); await M(p,'lid body');
await iso(p); await shot(p,'f45a.png');
console.log(await saveAs(p, D+'s11.cad.json','enc11'));
console.log(o.errors);
await o.browser.close();
