import { open, shot, drag, cam, bar, st, w, model, see, ring, rclick, keys, titled, under, cmds, clickExact, load, SW } from './h.mjs';
import { top } from './b.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/sw-verify/holes1.cad.json'); await cam(p, 'loaded');
await drag(p, 300, 300, 420, 200, { button: 'right' }); await w(p, 800); await cam(p, 'orbited'); await shot(p, 'v13-3d.png');
// find the disc on screen
let pts = []; for (let y = 200; y <= 800; y += 4) for (let x = 300; x <= 1100; x += 4) { const u = JSON.parse(await under(p, x, y)); if (u.some(c => /e_033/.test(c.ref))) pts.push([x, y, u[0].ref]); }
const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); console.log('circle area', Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), 'n', pts.length);
const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
const tops = {}; for (const q of pts) tops[q[2]] = (tops[q[2]] || 0) + 1; console.log('top candidate counts', JSON.stringify(tops));
for (const dx of [0, 4, 8]) console.log('dx', dx, (await under(p, cx + dx, cy)).slice(0, 200));
await p.mouse.click(cx + 6, cy); await w(p, 600); await st(p, 'click inside +6'); await shot(p, 'v13-sel.png');
await keys(p, '-6'); await w(p, 300); await p.keyboard.press('Enter'); await w(p, 2500); await st(p, '-6 enter'); await bar(p, '-6');
await p.keyboard.press('Escape'); await w(p, 300);
await load(p, SW + 'bracket3.cad.json'); await p.keyboard.press('Control+s'); await w(p, 1000); await shot(p, 'v13-save.png');
console.log(await p.evaluate(() => [...document.querySelectorAll('*')].filter(e => /DXF is not offered/.test(e.textContent) && ![...e.children].some(c => /DXF is not offered/.test(c.textContent))).map(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return JSON.stringify(e.textContent.slice(-160)) + ' h=' + Math.round(r.height) + ' scrollH=' + e.scrollHeight + ' overflow=' + s.overflow + ' clamp=' + s.webkitLineClamp; })));
console.log(errors); await browser.close();
