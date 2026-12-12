import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen } from './h.mjs';
const { browser, p, errors } = await open('');
const T = async (tag) => { const s = await (await import('./h.mjs')).see(p); console.log(tag+' TEXT: '+s.text.replace(/ \| History \| Sketches \| Bodies/,' || ')); };
await load(p, F); await histOpen(p);
// delete sketch 1
await rowIcon(p, 'Sketch 1', 'Delete this sketch'); await st(p,'trash sk1 once'); await T('trash sk1 once'); await shot(p,'c27a.png');
await rowIcon(p, 'Sketch 1', 'Delete this sketch').catch(e=>console.log('second press:', e.message)); await p.waitForTimeout(2500); await st(p,'trash sk1 twice'); await T('trash sk1 twice'); await shot(p,'c27b.png');
await p.mouse.move(170,400); await p.mouse.wheel(0,900); await p.waitForTimeout(500); await shot(p,'c27c.png'); await p.mouse.wheel(0,-900);
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo'); await T('undo');
console.log('errors', errors); await browser.close();
