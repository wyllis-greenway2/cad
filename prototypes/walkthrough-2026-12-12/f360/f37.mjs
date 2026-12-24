import { open, see, model, shot, rclick, M, titles, under, clickTitle, text, drag, clickText } from './my.mjs';
import { load, saveAs, zoomOut, iso, boxO } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(700);
await drag(p,167,445,167,250,{steps:15}); await p.waitForTimeout(2500);
await shot(p,'f37a.png');
await clickTitle(p,'Close'); await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>{ const e=[...document.querySelectorAll('[title]')].find(e=>e.title.startsWith('History')); const r=e.getBoundingClientRect(); return JSON.stringify({title:e.title, html:e.outerHTML.slice(0,600), around:[...document.elementsFromPoint(46,49)].map(x=>x.tagName+':'+(x.textContent||'').slice(0,20)).slice(0,5)}); }));
await p.screenshot({path:'f37b.png', clip:{x:0,y:0,width:200,height:100}});
// add a feature while rolled back: click top rim, type 30
await p.mouse.click(900,197); await p.waitForTimeout(500); await M(p,'rim?');
await p.keyboard.type('30'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await M(p,'pull while rolled back'); console.log((await see(p)).text.slice(0,300));
await clickTitle(p,'History'); await p.waitForTimeout(700); console.log((await see(p)).text.slice(0,400)); await shot(p,'f37c.png');
console.log(errors);
await browser.close();
