import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await rollAbove(p, 'Extrude 4 mm', 0);
const e = await scr(p,[30,-20,5]);
await p.mouse.click(e[0],e[1]); await p.waitForTimeout(600); await clickText(p,'Chamfer'); await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await rollEnd(p); await st(p,'at end'); await T(p,'at end');
await p.keyboard.press('Escape'); await p.waitForTimeout(600); await shot(p,'c34a.png'); await T(p,'closed'); await titles(p,'closed');
// export while a step is broken: does it say?
// repair: pencil on the broken fillet
await histOpen(p); await rowIcon(p, 'Fillet 5 mm ✕', 'Change the numbers').catch(e=>console.log('ERR', e.message.slice(0,200)));
await st(p,'pencil broken'); await T(p,'pencil broken'); await shot(p,'c34b.png');
await type(p,'2'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await st(p,'typed 2'); await T(p,'typed 2'); await shot(p,'c34c.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(600); await st(p,'esc');
console.log('errors', errors); await browser.close();
