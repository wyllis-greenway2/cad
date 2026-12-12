import { open, see, model, shot, rclick, drag } from '../lib.mjs';
const { browser, p, errors } = await open('');
await shot(p, 'p01a.png');
console.log(JSON.stringify(await see(p), null, 1));
console.log('title', await p.title());
// newcomer: left-drag on canvas (Tinkercad: drag shape / orbit with right), click, double click
await drag(p, 500, 400, 800, 600); await p.waitForTimeout(500);
await shot(p, 'p01b.png'); console.log('after left drag', JSON.stringify((await model(p)).message), (await see(p)).text);
await p.mouse.dblclick(700, 450); await p.waitForTimeout(500);
console.log('after dbl', (await see(p)).text);
// press keys a Tinkercad user would: R for rectangle? B for box, Ctrl+D
await p.keyboard.press('b'); await p.waitForTimeout(400); console.log('b', (await see(p)).text, (await model(p)).tool);
await p.keyboard.press('Escape');
// top right ... menu
const s = await see(p); 
await rclick(p, 700, 450); await p.waitForTimeout(800); await shot(p, 'p01c.png'); console.log('ring', JSON.stringify((await see(p)).titled));
await p.keyboard.press('Escape');
console.log(errors);
await browser.close();
