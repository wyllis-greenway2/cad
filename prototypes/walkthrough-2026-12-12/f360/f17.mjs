import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs } from './my2.mjs';
import { circleOnFloor } from './stage4.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const rel = (p)=>p.evaluate(()=>JSON.stringify(window.__cad.snapshot().project.commands.filter(c=>c.type==='addRelation').map(c=>[c.relation.kind,c.relation.value,c.relation.locked])));
const cen = (p)=>p.evaluate(()=>{const s=window.__cad.snapshot(); const f=JSON.stringify(s); const i=f.indexOf('"d/e_019.c"'); return f.slice(i-200,i+200)});
const { browser, p, errors } = await open('');
await load(p, D+'s3.cad.json'); await circleOnFloor(p);
await p.mouse.click(1000,700); await p.waitForTimeout(400);
await p.mouse.click(700,410); await p.waitForTimeout(400);
await p.keyboard.down('Shift'); await p.mouse.click(639,300); await p.keyboard.up('Shift'); await p.waitForTimeout(400);
await rclick(p,900,300); await p.waitForTimeout(500); await clickTitle(p,'Constraints'); await clickTitle(p,'Dimension'); await p.waitForTimeout(800);
await p.keyboard.type('6'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
console.log('typed 6 after Dimension:', await rel(p), (await model(p)).message);
// the app's way: click the number
await clickTitle(p,'Type a new number'); await p.waitForTimeout(500); console.log(JSON.stringify((await see(p)).inputs), (await see(p)).focus);
await p.keyboard.press('Control+a'); await p.keyboard.type('6'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
console.log('via bubble:', await rel(p), (await model(p)).message); await shot(p,'f17a.png');
// second dimension: centre to bottom inner wall (y=2 -> screen y 470)
await p.mouse.click(1000,700); await p.waitForTimeout(400);
const t = await titles(p); console.log(t.slice(0,8));
await browser.close();
