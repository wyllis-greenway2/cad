import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen, see, barPos, rowY, drag, rollAbove } from './h.mjs';
const { browser, p, errors } = await open('');
const T = async (tag) => { const s = await see(p); console.log(tag+' TEXT: '+s.text.replace(/ \| History \| Sketches \| Bodies/,' || ')); };
await load(p, F); await rollAbove(p, 'Fillet 5 mm', 0);
await st(p,'rolled before fillets'); await T('rolled'); await shot(p,'c31a.png');
// close the list: does anything say rolled back?
await p.keyboard.press('Escape'); await p.waitForTimeout(600); await shot(p,'c31b.png'); await T('closed'); await titles(p,'closed');
// go to 3D view (press Z twice? use right-drag orbit)
await drag(p, 1100, 600, 1000, 480, {button:'right'}); await p.waitForTimeout(1200); await shot(p,'c31c.png'); await st(p,'orbit');
console.log('errors', errors); await browser.close();
