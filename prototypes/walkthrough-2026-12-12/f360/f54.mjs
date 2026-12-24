import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const o = await open(''); const p = o.p;
await load(p, D+'s12.cad.json');
await clickTitle(p,'History'); await p.waitForTimeout(600);
const act = () => p.evaluate(()=>{const a=document.activeElement; return a.tagName+' ce='+(a.isContentEditable)+' v='+(a.value||'')});
const hdbl = async (x,y) => { await p.mouse.move(x,y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(130); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(700); };
await hdbl(80,320); console.log('step row (Extrude 21 mm):', await act(), (await see(p)).inputs);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
if (!(await model(p)).panel) { await clickTitle(p,'History'); await p.waitForTimeout(600); }
await hdbl(60,128); console.log('body row (Body 1 · Extrude):', await act(), (await see(p)).inputs);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
if (!(await model(p)).panel) { await clickTitle(p,'History'); await p.waitForTimeout(600); }
await hdbl(60,80); console.log('sketch row:', await act(), (await see(p)).inputs);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
if (!(await model(p)).panel) { await clickTitle(p,'History'); await p.waitForTimeout(600); }
await hdbl(60,176); console.log('hollow row:', await act(), (await see(p)).inputs); await shot(p,'f54a.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
if (!(await model(p)).panel) { await clickTitle(p,'History'); await p.waitForTimeout(600); }
// after a double click, does a single click on another row choose it?
await p.mouse.click(120,224); await p.waitForTimeout(600); console.log('pencil at:', (await titles(p)).filter(t=>/Change the numbers/.test(t)));
await p.mouse.click(120,224); await p.waitForTimeout(600); console.log('pencil at (2nd click):', (await titles(p)).filter(t=>/Change the numbers/.test(t)));
await o.browser.close();
