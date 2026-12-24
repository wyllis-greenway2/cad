import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await histOpen(p);
await rowIcon(p, 'Sketch 1', 'Edit this sketch'); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const o = await scr(p,[5,-20,0]); await p.mouse.click(o[0],o[1]); await p.waitForTimeout(800); await st(p,'line picked'); await shot(p,'c44a.png');
const s = await see(p); console.log(s.titled.filter(t=>/apply|fit|edge of the body/.test(t)).join(' | '));
await clickTitle(p,'On the edge of the body').catch(e=>console.log('ERR',e.message)); await p.waitForTimeout(2500);
await st(p,'applied on-edge'); await T(p,'applied on-edge'); await shot(p,'c44b.png');
console.log(await p.evaluate(()=>JSON.stringify(window.__cad.snapshot().project.commands.slice(-1)).slice(0,500)));
// now change the width to 80: does it still follow?
await p.mouse.click(1300,150); await p.waitForTimeout(300);
await p.mouse.click(o[0],o[1]); await p.waitForTimeout(800);
await clickTitle(p,'Type a new number').catch(e=>console.log('ERR',e.message)); await p.keyboard.press('Control+a'); await type(p,'80'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await st(p,'w=80'); await T(p,'w=80'); await shot(p,'c44c.png');
await clickText(p,'Exit sketch').catch(e=>console.log('ERR',e.message)); await p.waitForTimeout(3500); await st(p,'exit'); await T(p,'exit');
console.log('errors', errors); await browser.close();
