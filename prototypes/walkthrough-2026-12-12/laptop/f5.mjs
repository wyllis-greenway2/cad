import { open, see, model, shot, rclick, clickTitle, under, M, sketchPart } from './my.mjs';
const { browser, p, errors } = await open('?demo=box');
const cam = async (t) => { const m = await model(p); console.log(t, JSON.stringify(m.camera)); return m.camera; };
await p.mouse.move(900, 600);
await cam('start');
// trackpad two-finger scroll down, slow
for (const d of [1,2,4,6,8,6,4,2,1]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16); }
await p.waitForTimeout(400); await cam('scroll dy sum34');
for (const d of [1,2,4,6,8,6,4,2,1]) { await p.mouse.wheel(d, 0); await p.waitForTimeout(16); }
await p.waitForTimeout(400); await cam('scroll dx sum34');
// fast flick with a 100 and a 120 inside the stream
for (const d of [3,18,45,80,100,120,100,64,30,12,4,1]) { await p.mouse.wheel(0, -d); await p.waitForTimeout(16); }
await p.waitForTimeout(400); await cam('fast flick up sum 577 (with 100/120 inside)');
await shot(p,'f5a.png');
// pinch
await p.keyboard.down('Control');
for (const d of [1,2,3,4,3,2,1]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16); }
await p.keyboard.up('Control'); await p.waitForTimeout(400); await cam('pinch in(dy+16 ctrl)');
await p.keyboard.down('Control');
for (const d of [1,2,3,4,3,2,1]) { await p.mouse.wheel(0, -d); await p.waitForTimeout(16); }
await p.keyboard.up('Control'); await p.waitForTimeout(400); await cam('pinch out(dy-16 ctrl)');
// single wheel notch
await p.mouse.wheel(0, 100); await p.waitForTimeout(600); await cam('wheel notch 100');
await p.mouse.wheel(0, -100); await p.waitForTimeout(600); await cam('wheel notch -100');
// a lone trackpad delta of exactly 100? and 120, 53
await p.mouse.wheel(0, 53); await p.waitForTimeout(600); await cam('lone 53');
await p.mouse.wheel(0, 150); await p.waitForTimeout(600); await cam('lone 150');
await p.mouse.wheel(0, 33.33); await p.waitForTimeout(600); await cam('lone 33.33');
// shift + scroll, alt+scroll: orbit?
await p.keyboard.down('Shift'); for (const d of [4,8,8,4]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16);} await p.keyboard.up('Shift'); await p.waitForTimeout(400); await cam('shift+scroll');
await p.keyboard.down('Alt'); for (const d of [4,8,8,4]) { await p.mouse.wheel(0, d); await p.waitForTimeout(16);} await p.keyboard.up('Alt'); await p.waitForTimeout(400); await cam('alt+scroll');
console.log(errors); await browser.close();
