import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, '/home/user/cad/prototypes/walkthrough-2026-12-12/change/F.cad.json'); await st(p,'F loaded'); await shot(p,'c20a.png');
await p.mouse.click(32,32); await p.waitForTimeout(1000);
// persona: click the pocket floor, look for its feature in the list
const f = await scr(p,[20,-12,6]); console.log(f, (await under(p,f[0],f[1])).slice(0,150));
await p.mouse.click(f[0],f[1]); await p.waitForTimeout(800); await st(p,'pocket floor'); await text(p,'floor'); await shot(p,'c20b.png');
const rows = await p.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && /^(Sketch \d|Extrude|Fillet|Chamfer|Body 1)/.test(e.textContent||'')).map(e=>{const r=e.getBoundingClientRect(); const pr=e.closest('[class]'); const cs=getComputedStyle(e.parentElement); return e.textContent+'@'+Math.round(r.y)+' bg='+cs.backgroundColor+' cls='+(e.parentElement.className||'')+'/'+(e.parentElement.parentElement.className||'');}));
console.log(rows.join('\n'));
// scroll the list by wheel over it
await p.mouse.move(170,400); await p.mouse.wheel(0,600); await p.waitForTimeout(600); await shot(p,'c20c.png');
await p.mouse.wheel(0,600); await p.waitForTimeout(600); await shot(p,'c20d.png'); await titles(p,'scrolled');
console.log('errors', errors); await browser.close();
