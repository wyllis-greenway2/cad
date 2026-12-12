import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(700);
await drag(p,167,445,167,250,{steps:15}); await p.waitForTimeout(2500);
await M(p,'bar dragged'); await shot(p,'f36a.png'); let s = await see(p); console.log(s.text.slice(0,400));
// drag a row to reorder (F360): Fillet row above Hollow
await drag(p,80,236,80,150,{steps:12}); await p.waitForTimeout(1500); s = await see(p); console.log('reorder?', s.text.slice(0,300)); await M(p,'after row drag');
await clickTitle(p,'Close'); await p.waitForTimeout(600); await shot(p,'f36b.png'); s = await see(p); console.log('closed:', s.text.slice(0,300)); console.log(s.titled.slice(0,6));
// now model something while rolled back: push the top rim face up by typing
await p.mouse.click(880,200); await p.waitForTimeout(500); await M(p,'click');
console.log(errors);
await browser.close();
