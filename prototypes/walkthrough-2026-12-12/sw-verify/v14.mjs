import { open, shot, w, load, SW, bar } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, SW + 'bracket3.cad.json'); await p.keyboard.press('Control+s'); await w(p, 1000); await shot(p, 'v14-save.png');
console.log(await p.evaluate(() => [...document.querySelectorAll('*')].filter(e => /is not offered/.test(e.textContent) && ![...e.children].some(c => /is not offered/.test(c.textContent))).map(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return JSON.stringify(e.textContent) + ' h=' + Math.round(r.height) + ' scrollH=' + e.scrollHeight + ' overflow=' + s.overflow + ' clamp=' + s.webkitLineClamp; })));
console.log(errors); await browser.close();
