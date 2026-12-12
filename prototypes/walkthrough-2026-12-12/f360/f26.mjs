import { open, see, model, shot, rclick, M, titles, under, clickTitle, text } from './my.mjs';
import { load, saveAs, zoomOut, iso } from './my2.mjs';
const D='/home/user/cad/prototypes/walkthrough-2026-12-12/f360/';
const { browser, p, errors } = await open('');
await load(p, D+'s6.cad.json'); 
await zoomOut(p,4); await iso(p);
await clickTitle(p,'History'); await p.waitForTimeout(800);
await p.mouse.click(120,176); await p.waitForTimeout(900);
await M(p,'click hollow row'); await shot(p,'f26a.png'); let s = await see(p); console.log(s.text); console.log(s.titled.filter(t=>!/Double click|Choose this|Select what/.test(t)).join('\n')); console.log(s.inputs.join('\n'));
// right-click the row (F360: Edit Feature / Suppress)
await rclick(p,120,176); await p.waitForTimeout(800); await shot(p,'f26b.png'); s = await see(p); console.log('RCLICK:', s.text.slice(0,400)); console.log(s.titled.filter(t=>!/Double click|Choose this|Select what/.test(t)).slice(0,14).join('\n'));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await M(p,'after esc'); console.log((await see(p)).text.slice(0,300));
await browser.close();
