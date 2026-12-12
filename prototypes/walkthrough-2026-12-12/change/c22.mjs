import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
const { browser, p, errors } = await open('');
const last = async (n=1) => console.log('LAST', await p.evaluate((n)=>JSON.stringify(window.__cad.snapshot().project.commands.slice(-n)).slice(0,500), n));
const ins = async () => console.log('INPUTS', (await (await import('./h.mjs')).see(p)).inputs, 'focus', await p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.value||'')));
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/F.cad.json');
await p.mouse.click(32,32); await p.waitForTimeout(1000);
await p.mouse.dblclick(60,80); await p.waitForTimeout(800); await last(); await ins();
// rename a step row: Fillet 5 mm (first) at y=464
await p.mouse.dblclick(60,464,{delay:60}); await p.waitForTimeout(800); await ins(); await shot(p,'c22a.png');
await type(p,'Corner R5 left'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await text(p,'renamed?'); await last(); await st(p,'after rename'); await shot(p,'c22b.png');
// rename the boss extrude at y=224
await p.mouse.dblclick(70,224,{delay:60}); await p.waitForTimeout(800); await ins(); await type(p,'Boss'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await text(p,'renamed boss?'); await last();
// rename Body 1 · Extrude row
await p.mouse.dblclick(70,128,{delay:60}); await p.waitForTimeout(800); await ins(); await type(p,'Base'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await text(p,'renamed base?'); await last(); await shot(p,'c22c.png');
// undo the renames
await p.keyboard.press('Control+z'); await p.waitForTimeout(800); await text(p,'undo1'); await st(p,'undo1');
console.log('errors', errors); await browser.close();
