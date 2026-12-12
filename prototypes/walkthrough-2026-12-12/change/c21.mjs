import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/F.cad.json');
await p.mouse.click(32,32); await p.waitForTimeout(1000);
// persona: double click the Sketch 1 row to edit it
await p.mouse.dblclick(60,80); await p.waitForTimeout(800); await st(p,'dblclick row'); await text(p,'dblclick'); await shot(p,'c21a.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
// persona: right click the row
await p.mouse.click(120,80,{button:'right'}); await p.waitForTimeout(800); await st(p,'rclick row'); await text(p,'rclick row'); await shot(p,'c21b.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await st(p,'after esc');
console.log('errors', errors); await browser.close();
