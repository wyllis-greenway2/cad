import { see, model, shot, M, scan, mid, find, VEDGE, extent } from './my.mjs'; import { openTouch, T } from './touch.mjs';
const { browser, p, errors, cdp } = await openTouch('');
const t = T(cdp, p); const vp = p.viewportSize(); const cx=vp.width/2, cy=vp.height/2;
const inp = async (tag) => { const s = await see(p); console.log(tag, JSON.stringify(s.inputs), s.focus, '|', s.text.slice(0,260)); return s; };
const tapInput = async (i) => { const s = await see(p); const w = s.inputs[i].split('@')[1].split(',').map(Number); await t.tap(w[0], w[1]); };
await t.long(cx+100, cy+150); await t.tapTitle('Sketch'); await t.tapTitle('Rectangle'); await p.waitForTimeout(800);
await t.tap(cx, cy); await tapInput(0); await p.keyboard.type('60'); await tapInput(1); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
// pinch in (fingers together) to zoom out
await t.two([cx-200,cy+300],[cx+200,cy+300],[cx-80,cy+300],[cx+80,cy+300]); await M(p,'pinch');
await t.two([cx-60,cy+300],[cx+60,cy+300],[cx-160,cy+380],[cx-40,cy+380]); await M(p,'two-finger pan'); await shot(p,'f19a.png');
const e = await extent(p, (await find(p,/loop@e_001/,40))[0][1][0], (await find(p,/loop@e_001/,40))[0][1][1]); console.log(JSON.stringify(e));
await t.long(cx, cy+400); await shot(p,'f19b.png'); await t.tapTitle('Sketch'); await t.tapTitle('Circle'); await p.waitForTimeout(600);
await t.tap(e.cx, e.cy); await inp('circle first tap'); await shot(p,'f19c.png');
await tapInput(0); await p.keyboard.type('10'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'circle'); await shot(p,'f19d.png');
await t.tapTitle('Exit sketch'); await p.waitForTimeout(1500); await M(p,'exit'); await shot(p,'f19e.png'); await inp('after exit');
const sc = await scan(p, 16); const pts=(sc['d/loop@e_001.s0']||[]).sort((a,b)=>a[0]-b[0]); const pt=pts[Math.floor(pts.length*0.2)]; console.log('plate',pt,pts.length);
await t.tap(...pt); await M(p,'tap plate'); await shot(p,'f19f.png'); await inp('plate tapped');
console.log(JSON.stringify((await see(p)).titled));
console.log(errors); await browser.close();
