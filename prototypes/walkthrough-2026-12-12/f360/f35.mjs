import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(700);
const pen = async (t) => console.log(t, (await titles(p)).filter(t=>/Change|Take/.test(t)), (await model(p)).selection);
await p.mouse.click(120,176); await p.waitForTimeout(600); await pen('click hollow');
await p.mouse.click(120,128); await p.waitForTimeout(600); await pen('click extrude'); await shot(p,'f35a.png');
await p.mouse.click(120,128); await p.waitForTimeout(600); await pen('click extrude again');
await p.mouse.click(120,224); await p.waitForTimeout(600); await pen('click fillet');
// double click a row: F360 = edit feature
await p.mouse.dblclick(120,320); await p.waitForTimeout(900); await shot(p,'f35b.png'); let s = await see(p); console.log('dbl:', s.inputs, s.focus, JSON.stringify((await model(p)).op));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// drag the bar (y 445) up to under Fillet (y ~248)
await drag(p,167,445,167,250,{steps:15}); await p.waitForTimeout(2500);
await M(p,'bar dragged'); await shot(p,'f35c.png'); s = await see(p); console.log(s.text.slice(0,400));
await clickTitle(p,'Close'); await p.waitForTimeout(500); await shot(p,'f35d.png'); s = await see(p); console.log('closed:', s.text.slice(0,300)); console.log(s.titled.slice(0,5));
console.log(errors);
await browser.close();
