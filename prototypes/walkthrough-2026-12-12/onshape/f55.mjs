import { open, see, model, shot, brief, load, save, DL, titles, under, S, ring, dbl, drag } from './h.mjs';
const { browser, p, errors } = await open('');
await load(p, DL + 'asm.cad.json');
await p.keyboard.press('Escape');
await drag(p, 1000, 640, 900, 700, {button:'right'}); await p.waitForTimeout(1200);
await p.mouse.move(700, 400); await p.mouse.wheel(0, 400); await p.waitForTimeout(1000);
await ring(p, 150, 200, 'View', 'Cross section'); await p.waitForTimeout(1500);
await p.keyboard.press('Escape'); await p.waitForTimeout(800);
await ring(p, 150, 200, 'View', 'Cross section'); await p.waitForTimeout(1500);
let s = await see(p); console.log('second time:', s.text, (await model(p)).message); console.log(s.titled.slice(0,5));
await shot(p, 'f55-a.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(600);
// find plane edge: scan under() along y=300
for (let x = 20; x < 1380; x += 40) { const u = await under(p, x, 300); if (/sect|cut|d\/p_|plane/.test(u) && !/w\/X|w\/Y/.test(u)) console.log(x, u.slice(0,160)); }
console.log('h', (await model(p)).history.count, 'undo test');
await p.keyboard.press('Control+z'); await p.waitForTimeout(1500);
s = await see(p); console.log('ctrl+z:', s.text, (await model(p)).history);
await shot(p, 'f55-b.png');
console.log('errors', errors);
await browser.close();
