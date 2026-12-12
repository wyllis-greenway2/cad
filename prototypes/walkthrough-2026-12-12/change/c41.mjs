import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await rollAbove(p, 'Extrude 4 mm', 0); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
await st(p,'rolled'); 
// Ctrl+S: what does the export panel say about being rolled back?
await p.keyboard.press('Control+s'); await p.waitForTimeout(900); await text(p,'export panel'); await shot(p,'c41a.png');
const [d] = await Promise.all([p.waitForEvent('download',{timeout:15000}), p.getByRole('button',{name:'Export'}).last().click()]); await d.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/change/rolled.cad.json'); await p.waitForTimeout(800);
await T(p,'after save'); await shot(p,'c41b.png');
// export STEP while rolled back
await p.keyboard.press('Control+s'); await p.waitForTimeout(900);
await p.locator('select').first().selectOption({label: await p.evaluate(()=>[...document.querySelector('select').options].find(o=>/STEP/.test(o.textContent)).textContent)}); await p.waitForTimeout(500); await text(p,'step panel');
const [d2] = await Promise.all([p.waitForEvent('download',{timeout:20000}), p.getByRole('button',{name:'Export'}).last().click()]); await d2.saveAs('/home/user/cad/prototypes/walkthrough-2026-12-12/change/rolled.step'); await p.waitForTimeout(1500);
await T(p,'after step'); await shot(p,'c41c.png');
await browser.close();
// reopen in a fresh page
const o = await open(''); const q = o.p;
await load(q, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/rolled.cad.json'); await st(q,'reopened'); await T(q,'reopened'); await titles(q,'reopened'); await shot(q,'c41d.png');
// add a feature now: fillet the sharp corner (-30,-20)
const e = await scr(q,[-30,-20,5]); console.log((await under(q,e[0],e[1])).slice(0,120));
await q.mouse.click(e[0],e[1]); await q.waitForTimeout(500); await type(q,'4'); await q.keyboard.press('Enter'); await q.waitForTimeout(3000);
await st(q,'fillet added while rolled'); await T(q,'fillet added'); await histOpen(q); await T(q,'list'); await shot(q,'c41e.png');
await rollEnd(q); await st(q,'rolled to end'); await T(q,'rolled to end');
console.log('errors', errors, o.errors); await o.browser.close();
