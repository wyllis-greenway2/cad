import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove, rollEnd, model } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await histOpen(p);
await rowIcon(p, 'Sketch 5', 'Edit this sketch'); await p.waitForTimeout(1500); await st(p,'edit sk5'); await shot(p,'c42a.png');
await p.keyboard.press('Escape'); // close the panel? 
await p.waitForTimeout(400); await st(p,'after esc'); await T(p,'after esc');
const c = await scr(p,[21.46+2,11.46,10]); console.log((await under(p,c[0],c[1])).slice(0,200));
await p.mouse.click(c[0],c[1]); await p.waitForTimeout(700); await st(p,'circle picked'); const s = await see(p); console.log(s.titled.filter(t=>!/rename|Choose this|Select what|Select this|Hidden|Look along|Undo|Redo/.test(t)).join(' | ')); await shot(p,'c42b.png');
await clickTitle(p,'Type a new number'); await p.keyboard.press('Control+a'); await type(p,'5'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); await st(p,'dia 5'); await T(p,'dia 5'); await shot(p,'c42c.png');
// a copy: click one, what does it offer?
const c2 = await scr(p,[15.46+3,11.46,10]); console.log((await under(p,c2[0],c2[1])).slice(0,200));
await p.mouse.click(c2[0],c2[1]); await p.waitForTimeout(700); await st(p,'copy picked'); const s2 = await see(p); console.log(s2.titled.filter(t=>!/rename|Choose this|Select what|Select this|Hidden|Look along|Undo|Redo/.test(t)).join(' | ')); await T(p,'copy picked'); await shot(p,'c42d.png');
await p.mouse.dblclick(c2[0],c2[1]); await p.waitForTimeout(900); await st(p,'copy dbl'); await T(p,'copy dbl'); await shot(p,'c42e.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await clickText(p,'Exit sketch'); await p.waitForTimeout(4000); await st(p,'exit'); await T(p,'exit'); await shot(p,'c42f.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo');
console.log('errors', errors); await browser.close();
