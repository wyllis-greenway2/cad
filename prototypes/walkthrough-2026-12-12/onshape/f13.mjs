import { open, see, model, shot, flange, brief, titles } from './h.mjs';
const { browser, p, errors } = await open('');
await flange(p);
console.log(await brief(p)); console.log((await see(p)).text);
await shot(p, 'f13-a.png');
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
// Onshape: Shift+7 iso, F zoom to fit
await p.keyboard.press('Shift+7'); await p.waitForTimeout(800);
console.log('after shift+7', await brief(p));
await p.keyboard.press('f'); await p.waitForTimeout(800);
console.log('after f', await brief(p), (await see(p)).text);
await shot(p, 'f13-b.png');
console.log('errors', errors);
await browser.close();
