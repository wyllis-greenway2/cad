import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600);
const act = () => p.evaluate(()=>{const a=document.activeElement; return a.tagName+' v='+(a.value||'')});
const hdbl = async (x,y) => { await p.mouse.move(x,y); await p.waitForTimeout(200); await p.mouse.click(x,y,{clickCount:1}); await p.waitForTimeout(140); await p.mouse.click(x,y,{clickCount:2}); await p.waitForTimeout(800); };
for (const [n,y] of [['Extrude 21 mm step',320],['Hollow',176],['Body 1 · Extrude',128],['Sketch 1',80]]) {
  await hdbl(70,y); console.log(n, '->', await act(), (await see(p)).inputs); if (y===128) await shot(p,'f55a.png');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  if (!(await model(p)).panel) { await clickTitle(p,'History'); await p.waitForTimeout(600); }
}
await p.getByText('Bodies',{exact:true}).click(); await p.waitForTimeout(500);
await hdbl(70,128); console.log('Bodies tab, Body 2 ->', await act(), (await see(p)).inputs);
await p.keyboard.press('Control+a'); await p.keyboard.type('Lid'); await p.keyboard.press('Enter'); await p.waitForTimeout(600); console.log((await see(p)).text.slice(0,200));
await o.browser.close();
