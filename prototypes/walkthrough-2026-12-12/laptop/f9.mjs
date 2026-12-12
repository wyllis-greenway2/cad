import { open, see, model, shot, rclick, clickTitle, under, M, sketchAll, scan, mid, find, extrudePlate, drag, fillets, scroll, pinch } from './my.mjs';
const { browser, p, errors } = await open('');
await sketchAll(p); await extrudePlate(p); await fillets(p); await M(p,'2 fillets'); await shot(p,'f9a.png');
// trackpad orbit: one-finger drag on blank
await drag(p, 200, 700, 300, 650); await p.waitForTimeout(500); await M(p,'left-drag blank');
// left-drag on the body
let top = (await find(p, /f@0,0,1,10$/, 30))[0][1];
await drag(p, top[0], top[1], top[0]+80, top[1]-30); await p.waitForTimeout(500); await M(p,'left-drag on body'); await shot(p,'f9b.png');
// move: double click body, M, type 15 Enter
top = (await find(p, /f@0,0,1,10$/, 30))[0][1];
await p.mouse.dblclick(top[0], top[1]); await p.waitForTimeout(600); await M(p,'dbl'); await shot(p,'f9c.png');
console.log(JSON.stringify(await see(p)));
await p.keyboard.press('m'); await p.waitForTimeout(500); await M(p,'m'); await shot(p,'f9d.png');
console.log(JSON.stringify(await see(p)));
await p.keyboard.type('15'); await p.waitForTimeout(400); await shot(p,'f9e.png'); await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await M(p,'moved');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// save
const dl = p.waitForEvent('download', {timeout:8000}).catch(e=>null);
await p.keyboard.press('Control+s'); await p.waitForTimeout(800); await shot(p,'f9f.png'); console.log(JSON.stringify(await see(p)));
await p.keyboard.press('Enter'); const d = await dl; console.log('download', d && d.suggestedFilename());
await p.waitForTimeout(500); await shot(p,'f9g.png'); await M(p,'saved');
console.log(errors); await browser.close();
