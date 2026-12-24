import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, G, T, histOpen, rowIcon, see, barPos, rowY, drag, rollAbove } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, G); await rollAbove(p, 'Extrude 4 mm', 0);
await st(p,'rolled after pocket'); await T(p,'rolled'); await shot(p,'c33a.png');
const e = await scr(p,[30,-20,5]); console.log((await under(p,e[0],e[1])).slice(0,150));
await p.mouse.click(e[0],e[1]); await p.waitForTimeout(600); await clickText(p,'Chamfer'); await type(p,'8'); await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
await st(p,'chamfer inserted'); await T(p,'chamfer inserted'); await shot(p,'c33b.png');
// roll forward: click the last faded row
await p.mouse.move(170,400); await p.mouse.wheel(0,1500); await p.waitForTimeout(500); await shot(p,'c33c.png');
const b = await barPos(p); console.log('bar', b);
await p.mouse.move(b[0],b[1]); await p.mouse.down(); await p.mouse.move(b[0], 600, {steps:8}); await p.waitForTimeout(1500); await p.mouse.move(b[0], 628, {steps:3}); await p.waitForTimeout(1500); await p.mouse.up(); await p.waitForTimeout(4000);
await st(p,'rolled forward'); await T(p,'rolled forward'); await shot(p,'c33d.png');
await p.mouse.move(170,300); await p.mouse.wheel(0,-300); await p.waitForTimeout(500); await shot(p,'c33e.png');
const reds = await p.evaluate(()=>[...document.querySelectorAll('.cad-window *')].filter(e=>e.children.length===0&&/✕/.test(e.textContent)).map(e=>{const r=e.getBoundingClientRect();return e.textContent+'@'+Math.round(r.x)+','+Math.round(r.y+r.height/2);}));
console.log(reds);
if (reds[0]) { const m = reds[0].match(/@(\d+),(\d+)/); await p.mouse.move(+m[1]+20,+m[2]); await p.waitForTimeout(800); await T(p,'hover red'); await shot(p,'c33f.png'); await p.mouse.click(+m[1]+20,+m[2]); await p.waitForTimeout(800); await st(p,'click red'); await T(p,'click red'); const s = await see(p); console.log(s.titled.filter(t=>Math.abs(+t.split(',').pop()-(+m[2]))<14).join(' | ')); await shot(p,'c33g.png'); }
console.log('errors', errors); await browser.close();
