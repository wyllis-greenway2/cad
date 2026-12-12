import { open, st, text, titles, scr, type, save, load, shot, clickText, clickTitle, ring, rclick, clickW, under, F, rows, histOpen, rowIcon, setLen, see } from './h.mjs';
const { browser, p, errors } = await open('');
const T = async (tag) => { const s = await see(p); console.log(tag+' TEXT: '+s.text.replace(/ \| History \| Sketches \| Bodies/,' || ')); };
await load(p, F); await histOpen(p);
await rowIcon(p, 'Extrude 15 mm', 'Take this step out'); await st(p,'trash boss once'); await T('trash boss once'); await shot(p,'c28a.png');
await rowIcon(p, 'Extrude 15 mm', 'Take this step out').catch(e=>console.log('second press:', e.message)); await p.waitForTimeout(3000); await st(p,'trash boss twice'); await T('trash boss twice'); await shot(p,'c28b.png');
// hover red rows to read why
const reds = await p.evaluate(()=>[...document.querySelectorAll('.cad-window *')].filter(e=>e.children.length===0&&/✕/.test(e.textContent)).map(e=>{const r=e.getBoundingClientRect();let t='';for(let a=e;a&&!t;a=a.parentElement)t=a.title||'';return e.textContent+'@'+Math.round(r.x)+','+Math.round(r.y+r.height/2)+' title='+t;}));
console.log(reds.join('\n'));
// click the red row
const m = reds[0] && reds[0].match(/@(\d+),(\d+)/); if (m) { await p.mouse.click(+m[1]+10,+m[2]); await p.waitForTimeout(800); await st(p,'click red row'); await T('click red'); await shot(p,'c28c.png'); const s = await see(p); console.log(s.titled.filter(t=>Math.abs(+t.split(',').pop()-(+m[2]))<14).join(' | ')); }
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await shot(p,'c28d.png'); await T('closed');
await p.keyboard.press('Control+z'); await p.waitForTimeout(3000); await st(p,'undo'); await T('undo');
console.log('errors', errors); await browser.close();
