import { open, see, model, shot, under } from '../lib.mjs';
const { browser, p, errors } = await open('?demo=box', {viewport:{width:1280,height:720}});
const badge = async t => { const s = await see(p); const m = await model(p); console.log(t, JSON.stringify(m.selection), JSON.stringify(s.titled.filter(x=>!/^(Put this|Settings and|History:|Look along|The selected plane|Undo|Redo)/.test(x))), '|', s.text.slice(0,200), JSON.stringify(s.inputs)); };
for (const [x,y] of [[620,160],[620,330],[450,330],[800,330]]) console.log(x,y,(await under(p,x,y)).slice(0,120));
await p.mouse.click(620,160); await p.waitForTimeout(600); await badge('top'); await shot(p,'v3a.png');
await p.keyboard.type('5'); await p.waitForTimeout(800); await badge('typed 5'); await shot(p,'v3b.png');
await p.keyboard.press('Enter'); await p.waitForTimeout(2000); const m = await model(p); console.log(JSON.stringify(m.kernel)); await shot(p,'v3c.png');
await p.keyboard.press('Control+z'); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
for (const [x,y] of [[450,330],[800,330]]) { await p.mouse.click(x,y); await p.waitForTimeout(600); await badge('face '+x); await shot(p,'v3f'+x+'.png'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
console.log(errors); await browser.close();
