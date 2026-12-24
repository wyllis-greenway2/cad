import { see, model, shot, M, scan, mid, find, VEDGE } from './my.mjs'; import { openTouch, T } from './touch.mjs';
const { browser, p, errors, cdp } = await openTouch('');
const t = T(cdp, p); const vp = p.viewportSize(); const cx=vp.width/2, cy=vp.height/2;
const inp = async (tag) => { const s = await see(p); console.log(tag, JSON.stringify(s.inputs), s.focus, '|', s.text.slice(0,230)); return s; };
const sizes = async (tag) => console.log(tag, JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('[title],input,button')].map(e=>{const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return r.width>0&&s.visibility!=='hidden'&&(r.width<40||r.height<40)? (e.title||e.tagName+':'+(e.value||e.textContent)).slice(0,22)+':'+Math.round(r.width)+'x'+Math.round(r.height):null}).filter(Boolean))));
await t.long(cx+100, cy+150); await t.tapTitle('Sketch'); await t.tapTitle('Rectangle'); await p.waitForTimeout(800);
await t.tap(cx, cy); await sizes('small targets, rect in hand');
let s = await inp('after first tap');
// tap the width field
const w = s.inputs[0].split('@')[1].split(',').map(Number); await t.tap(w[0], w[1]); await p.waitForTimeout(400); s = await inp('tapped width'); console.log(await p.evaluate(()=>{const a=document.activeElement; return a.tagName+' inputmode='+a.inputMode+' type='+a.type+' font='+getComputedStyle(a).fontSize}));
await shot(p,'f18a.png');
await p.keyboard.type('60'); await p.waitForTimeout(300); s = await inp('typed 60');
const h = s.inputs[1].split('@')[1].split(',').map(Number); await t.tap(h[0], h[1]); await p.keyboard.type('40'); await p.waitForTimeout(300); s = await inp('typed 40'); await shot(p,'f18b.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'enter'); s = await inp('after enter'); await shot(p,'f18c.png');
console.log(errors); await browser.close();
