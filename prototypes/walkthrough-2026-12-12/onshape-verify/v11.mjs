import { open, see, model, shot, under, menu, st, last, K, w, openFile, THEIR, MY } from './k.mjs';
const { browser, p, errors } = await open('');
await openFile(p, THEIR + 'asm.cad.json'); await p.keyboard.press('Escape'); await w(p, 800);
await p.mouse.click(32, 32); await w(p, 1000);
let s = await see(p); console.log('HISTORY', s.text.slice(0, 1500)); console.log(JSON.stringify(s.titled.slice(0, 12)));
console.log('tabs', await p.evaluate(() => [...document.querySelectorAll('*')].filter(e => ['History','Sketches','Bodies'].includes(e.textContent.trim()) && e.children.length === 0).map(e => { const r = e.getBoundingClientRect(); return e.textContent + ' title=' + JSON.stringify(e.getAttribute('title') ?? e.parentElement.getAttribute('title')) + ' @' + Math.round(r.x) + ',' + Math.round(r.y); })));
console.log('panel', await p.evaluate(() => { const els = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 20 && getComputedStyle(e).overflowY !== 'visible' && e.clientHeight > 100); return els.map(e => e.clientHeight + '/' + e.scrollHeight + ' ' + e.className); }));
await shot(p, 'v11-hist.png');
await p.mouse.click(32, 32); await w(p, 500);
// STEP export, everything
await p.mouse.click(1368, 32); await w(p, 700); await p.getByText('Export', { exact: false }).first().click(); await w(p, 1200);
s = await see(p); console.log('EXPORT DLG', s.text.slice(0, 900), JSON.stringify(s.inputs)); await shot(p, 'v11-export.png');
console.log(errors); await browser.close();
