import { open, see, model, shot, rclick, drag, clickText } from '../lib.mjs';
const { browser, p, errors } = await open('');
await drag(p, 500, 300, 800, 500); await p.waitForTimeout(600);
console.log('after left drag only', JSON.stringify((await model(p)).camera), (await see(p)).text);
await shot(p, 'p02a.png');
await p.mouse.click(1368, 32); await p.waitForTimeout(700);
await shot(p, 'p02b.png'); const s = await see(p); console.log(s.text); console.log(s.titled.join('\n'));
await browser.close();
