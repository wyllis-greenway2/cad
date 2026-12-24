import { open, see, model, shot, rclick, clickTitle, M, drag, find, scan, mid } from './my.mjs';
const { browser, p, errors } = await open('?demo=box', {viewport:{width:1280,height:720}});
const badge = async (t) => { const s = await see(p); console.log(t, JSON.stringify(s.titled.filter(x=>!/^(Put this|Settings and|History:|Look along|The selected plane|Undo|Redo)/.test(x))), '|', s.text.slice(0,150)); };
for (const re of [/f@0,0,1,20$/, /f@1,0,0,20$/, /f@0,1,0,10$/]) { const f=(await find(p,re,30))[0]; await p.mouse.click(...f[1]); await p.waitForTimeout(500); await badge('face '+f[0]); await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
// keyboard-heavy hole: select top face, press C
const top=(await find(p,/f@0,0,1,20$/,30))[0][1]; await p.mouse.click(...top); await p.waitForTimeout(400);
await p.keyboard.press('c'); await p.waitForTimeout(1200); await M(p,'C with face selected'); await shot(p,'f21a.png'); await badge('C');
const vp=p.viewportSize(); await p.mouse.click(vp.width/2+40, vp.height/2-20); await p.mouse.move(vp.width/2+70, vp.height/2-20,{steps:3}); await p.keyboard.type('6'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await M(p,'circle 6');
await p.keyboard.press('Escape'); await p.waitForTimeout(300); await M(p,'esc1'); await badge('esc1');
await p.keyboard.press('Escape'); await p.waitForTimeout(800); await M(p,'esc2 (does Esc leave the sketch?)'); await badge('esc2');
await clickTitle(p,'Exit sketch').catch(e=>console.log('no exit button')); await p.waitForTimeout(1200); await M(p,'exit'); await badge('exit'); await shot(p,'f21b.png');
await p.keyboard.type('-5'); await p.waitForTimeout(600); await shot(p,'f21c.png'); await badge('typed -5'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await M(p,'cut -5'); await shot(p,'f21d.png'); await badge('after cut');
console.log(errors); await browser.close();
