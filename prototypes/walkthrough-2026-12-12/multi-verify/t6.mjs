import { open, see, shot, W, P, load, st, text, type, hist, ring, clickText } from './v.mjs';
const { browser, p, errors } = await open('');
await load(p, 'asm4.cad.json');
console.log('start', await st(p));
let [x, y] = await P(p, [50, 50, 8]);
await p.mouse.dblclick(x, y, { delay: 90 }); await W(p, 800); console.log('sel', (await st(p)).split('::')[2]);
await p.keyboard.press('m'); await W(p, 700); await type(p, '30'); await W(p, 400); await p.keyboard.press('Enter'); await W(p, 2500);
console.log('plate move', await st(p), '\n', await text(p)); await shot(p, 't6a.png');
await p.keyboard.press('Escape'); await W(p, 400); await p.keyboard.press('Escape'); await p.mouse.click(1250, 150); await W(p, 500);
console.log('after esc', await st(p));
// history
await p.mouse.click(32, 32); await W(p, 1000); await shot(p, 't6b.png');
console.log(await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.textContent.trim(); if (!t) continue; const r = n.parentElement.getBoundingClientRect(); if (r.width) out.push(`${t.slice(0,40)}@${Math.round(r.x)},${Math.round(r.y)}`); } return out.join(' ; '); }));
console.log(await p.evaluate(() => { let best = []; for (const e of document.querySelectorAll('*')) { const s = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 100) { const r = e.getBoundingClientRect(); best.push(`${e.tagName}.${e.className} oy=${s.overflowY} sh=${e.scrollHeight} ch=${e.clientHeight} top=${Math.round(r.top)} bot=${Math.round(r.bottom)} st=${e.scrollTop}`); } } return best.join('\n'); }));
// bodies list
await clickText(p, 'Bodies'); await W(p, 800);
await p.getByText('Body 2', { exact: true }).first().click(); await W(p, 500); await p.getByText('Body 3', { exact: true }).first().click({ modifiers: ['Shift'] }); await W(p, 500); console.log('shift', (await st(p)).split('::')[2]);
await p.getByText('Body 2', { exact: true }).first().click(); await W(p, 500); await p.getByText('Body 3', { exact: true }).first().click({ modifiers: ['Control'] }); await W(p, 500); console.log('ctrl', (await st(p)).split('::')[2]); await shot(p, 't6c.png');
await p.keyboard.press('F2'); await W(p, 500); console.log('F2', (await see(p)).inputs);
await p.getByText('Body 3', { exact: true }).first().click({ button: 'right' }); await W(p, 800); console.log('rclick', await text(p)); await shot(p, 't6d.png');
await p.keyboard.press('Escape'); await W(p, 300);
await p.mouse.click(32, 32); await W(p, 500); await p.mouse.click(1250, 150); await W(p, 500);
await p.keyboard.press('Control+a'); await W(p, 800); console.log('ctrl+a', (await st(p)).split('::')[2]);
console.log(errors); await browser.close();
