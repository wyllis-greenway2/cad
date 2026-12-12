import { open, see, model, shot, rclick, clickTitle, M, drag } from './my.mjs';
const { browser, p, errors } = await open('');
const foc = async (t) => console.log(t, await p.evaluate(()=>{const a=document.activeElement; const r=a.getBoundingClientRect(); return a.tagName+' '+(a.title||a.textContent||'').slice(0,40)+' @'+Math.round(r.x)+','+Math.round(r.y)+' outline:'+getComputedStyle(a).outlineStyle+' '+getComputedStyle(a).outlineWidth}));
for (let i=0;i<6;i++){ await p.keyboard.press('Tab'); await foc('Tab'+i); }
await p.keyboard.press('Shift+Tab'); await foc('ShiftTab');
await shot(p,'f12a.png');
await p.keyboard.press('o'); await p.waitForTimeout(500); await shot(p,'f12b.png'); await M(p,'O');
console.log(JSON.stringify((await see(p)).titled.slice(0,10)));
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await shot(p,'f12c.png'); await foc('arrow');
await p.keyboard.press('ArrowUp'); await p.waitForTimeout(200); await shot(p,'f12c2.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(500); await shot(p,'f12d.png'); console.log(JSON.stringify((await see(p)).titled.slice(0,12)));
await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'after 2nd enter'); await shot(p,'f12e.png');
console.log(JSON.stringify(await see(p)));
// try typing numbers without a pointer
await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'typed 60 tab 40 enter no pointer'); await shot(p,'f12f.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(500); await M(p,'enter again');
console.log(errors); await browser.close();
