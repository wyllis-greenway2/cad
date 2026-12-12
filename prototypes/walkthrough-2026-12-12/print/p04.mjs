import { open, see, model, shot, rclick, drag, clickText } from '../lib.mjs';
const { browser, p, errors } = await open('');
await p.mouse.click(1368, 32); await p.waitForTimeout(500);
await clickText(p, 'Open tutorial'); await p.waitForTimeout(1000);
await p.mouse.click(621, 260); 
for (let i=0;i<6;i++){ await p.waitForTimeout(2500); await shot(p, `p04_${i}.png`); const s=await see(p); console.log(i, s.text.slice(0,400)); if(i==0) console.log(s.titled.join('\n')); }
console.log(errors);
await browser.close();
