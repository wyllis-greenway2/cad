import { open, see, model, shot, rclick, clickTitle, clickText } from '../lib.mjs';
const { browser, p, errors } = await open('');
await shot(p, 'f1a.png');
console.log(JSON.stringify(await see(p)));
await p.mouse.click(1368, 32); await p.waitForTimeout(600);
await shot(p, 'f1b.png');
console.log(JSON.stringify(await see(p)));
await clickText(p, 'Settings'); await p.waitForTimeout(600);
await shot(p, 'f1c.png');
console.log(JSON.stringify(await see(p)));
try { await clickText(p, 'Settings page'); await p.waitForTimeout(800); await shot(p, 'f1d.png');
console.log(await p.evaluate(()=>document.body.innerText.slice(0,6000))); } catch(e){console.log('ERR',e.message)}
console.log(errors);
await browser.close();
